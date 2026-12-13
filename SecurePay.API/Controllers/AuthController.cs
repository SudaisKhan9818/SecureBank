using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Antiforgery;
using Microsoft.AspNetCore.Authorization;
using Microsoft.EntityFrameworkCore;
using System.ComponentModel.DataAnnotations;
using System.Security.Cryptography;
using Microsoft.AspNetCore.RateLimiting;
using SecurePay.Domain.Entities;
using SecurePay.Infrastructure.Data;
using SecurePay.Infrastructure.Services;

namespace SecurePay.API.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    [Authorize]
    public class AuthController : ControllerBase
    {
        private static readonly string DummyPasswordHash = BCrypt.Net.BCrypt.HashPassword(
            Convert.ToBase64String(RandomNumberGenerator.GetBytes(32)));

        private readonly AppDbContext _context;
        private readonly JwtService _jwtService;
        private readonly EncryptionService _encryptionService;
        private readonly IAntiforgery _antiforgery;

        public AuthController(AppDbContext context, JwtService jwtService, EncryptionService encryptionService, IAntiforgery antiforgery)
        {
            _context = context;
            _jwtService = jwtService;
            _encryptionService = encryptionService;
            _antiforgery = antiforgery;
        }

        [HttpGet("csrf")]
        [AllowAnonymous]
        public IActionResult GetCsrfToken()
        {
            var tokens = _antiforgery.GetAndStoreTokens(HttpContext);
            return Ok(new { token = tokens.RequestToken });
        }

        [HttpGet("session")]
        public IActionResult Session()
        {
            return Ok(new
            {
                name = User.Identity?.Name,
                role = User.FindFirst(System.Security.Claims.ClaimTypes.Role)?.Value
            });
        }

        [HttpPost("logout")]
        public IActionResult Logout()
        {
            Response.Cookies.Delete("SecurePay.Session", new CookieOptions
            {
                HttpOnly = true,
                Secure = !HttpContext.RequestServices.GetRequiredService<IWebHostEnvironment>().IsDevelopment(),
                SameSite = SameSiteMode.Lax,
                Path = "/api"
            });
            return NoContent();
        }

        // ===== REGISTER - Bank Account Kholna =====
        [HttpPost("register")]
        [AllowAnonymous]
        [EnableRateLimiting("auth")]
        public async Task<IActionResult> Register([FromBody] RegisterDto dto)
        {
            var email = dto.Email.Trim().ToLowerInvariant();
            if (await _context.Users.AnyAsync(u => u.Email.ToLower() == email))
                return BadRequest(new { message = "Email already registered" });

            // Password ko Hash karo - Plain me kabhi nahi
            var passwordHash = BCrypt.Net.BCrypt.HashPassword(dto.Password);

            // CNIC ko Encrypt karo
            string? cnicEncrypted = null;
            if (!string.IsNullOrEmpty(dto.Cnic))
            {
                cnicEncrypted = _encryptionService.Encrypt(dto.Cnic);
            }

            var user = new User
            {
                Name = dto.Name,
                Email = email,
                PasswordHash = passwordHash,
                CnicEncrypted = cnicEncrypted,
                Phone = dto.Phone,
                Role = "User",
                CreatedAt = DateTime.UtcNow
            };

            await using var registrationTransaction = await _context.Database.BeginTransactionAsync();
            _context.Users.Add(user);
            await _context.SaveChangesAsync();

            // Register hote hi Bank Account banao
            var accountNumber = "PK00SECURE" + RandomNumberGenerator.GetInt32(100000, 1000000).ToString();
            var bankAccount = new BankAccount
            {
                UserId = user.Id,
                AccountNumber = accountNumber,
                AccountType = "Savings",
                Balance = 0,
                Currency = "PKR",
                KycStatus = "Pending",
                IsActive = true,
                CreatedAt = DateTime.UtcNow
            };

            _context.BankAccounts.Add(bankAccount);
            await _context.SaveChangesAsync();
            await registrationTransaction.CommitAsync();

            var token = _jwtService.GenerateToken(user);
            SetSessionCookie(token);

            return Ok(new
            {
                message = "Account created successfully",
                userId = user.Id,
                name = user.Name,
                role = user.Role
            });
        }

        // ===== LOGIN - Bank Me Enter Hona =====
        [HttpPost("login")]
        [AllowAnonymous]
        [EnableRateLimiting("auth")]
        public async Task<IActionResult> Login([FromBody] LoginDto dto)
        {
            var email = dto.Email.Trim().ToLowerInvariant();
            var user = await _context.Users.FirstOrDefaultAsync(u => u.Email.ToLower() == email && !u.IsDeleted);
            var passwordMatches = BCrypt.Net.BCrypt.Verify(dto.Password, user?.PasswordHash ?? DummyPasswordHash);
            if (user == null)
                return Unauthorized(new { message = "Invalid email or password" });

            if (user.LockedUntil.HasValue && user.LockedUntil > DateTime.UtcNow)
                return Unauthorized(new { message = "Invalid email or password" });

            if (!passwordMatches)
            {
                user.FailedLoginAttempts++;
                if (user.FailedLoginAttempts >= 5)
                {
                    user.LockedUntil = DateTime.UtcNow.AddMinutes(15);
                    user.FailedLoginAttempts = 0;
                }
                await _context.SaveChangesAsync();
                return Unauthorized(new { message = "Invalid email or password" });
            }

            // Login kamyab - Counter reset
            user.FailedLoginAttempts = 0;
            user.LockedUntil = null;
            await _context.SaveChangesAsync();

            var token = _jwtService.GenerateToken(user);
            SetSessionCookie(token);

            return Ok(new
            {
                message = "Login successful",
                userId = user.Id,
                name = user.Name,
                role = user.Role
            });
        }

        private void SetSessionCookie(string token)
        {
            var isDevelopment = HttpContext.RequestServices.GetRequiredService<IWebHostEnvironment>().IsDevelopment();
            Response.Cookies.Append("SecurePay.Session", token, new CookieOptions
            {
                HttpOnly = true,
                Secure = !isDevelopment,
                SameSite = SameSiteMode.Lax,
                Path = "/api",
                MaxAge = TimeSpan.FromMinutes(15),
                IsEssential = true
            });
        }
    }

    // ===== DTOs - Isi file me hain, alag file banane ki zaroorat nahi =====
    public class RegisterDto
    {
        [Required, StringLength(100, MinimumLength = 2)]
        public string Name { get; set; } = string.Empty;
        [Required, EmailAddress, StringLength(254)]
        public string Email { get; set; } = string.Empty;
        [Required, MinLength(12), MaxLength(128), RegularExpression(@"^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z\d]).+$", ErrorMessage = "Use 12 or more characters with upper case, lower case, a number, and a symbol.")]
        public string Password { get; set; } = string.Empty;
        [RegularExpression(@"^$|^[0-9]{13}$")]
        public string? Cnic { get; set; }
        [StringLength(24)]
        public string? Phone { get; set; }
    }

    public class LoginDto
    {
        [Required, EmailAddress, StringLength(254)]
        public string Email { get; set; } = string.Empty;
        [Required, StringLength(128)]
        public string Password { get; set; } = string.Empty;
    }
}
