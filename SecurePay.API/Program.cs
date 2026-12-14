using System.Text;
using System.Security.Claims;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Antiforgery;
using Microsoft.AspNetCore.Authorization;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using System.Threading.RateLimiting;
using SecurePay.Infrastructure.Data;
using SecurePay.Infrastructure.Services;

var builder = WebApplication.CreateBuilder(args);
var jwtKey = builder.Configuration["Jwt:Key"];
if (string.IsNullOrWhiteSpace(jwtKey))
    jwtKey = Environment.GetEnvironmentVariable("JWT_KEY");
if (string.IsNullOrWhiteSpace(jwtKey) || Encoding.UTF8.GetByteCount(jwtKey) < 32)
    throw new InvalidOperationException("Configure Jwt:Key or JWT_KEY with at least 32 UTF-8 bytes using user-secrets or the deployment environment.");
var jwtIssuer = builder.Configuration["Jwt:Issuer"];
if (string.IsNullOrWhiteSpace(jwtIssuer))
    jwtIssuer = Environment.GetEnvironmentVariable("JWT_ISSUER");
var jwtAudience = builder.Configuration["Jwt:Audience"];
if (string.IsNullOrWhiteSpace(jwtAudience))
    jwtAudience = Environment.GetEnvironmentVariable("JWT_AUDIENCE");
if (string.IsNullOrWhiteSpace(jwtIssuer) || string.IsNullOrWhiteSpace(jwtAudience))
    throw new InvalidOperationException("Configure Jwt:Issuer and Jwt:Audience in the deployment environment.");
var cnicKey = builder.Configuration["Cnic:Key"];
if (string.IsNullOrWhiteSpace(cnicKey))
    cnicKey = Environment.GetEnvironmentVariable("CNIC_KEY");
try
{
    if (Convert.FromBase64String(cnicKey ?? string.Empty).Length != 32)
        throw new InvalidOperationException("Configure Cnic:Key as a Base64-encoded 32-byte key.");
}
catch (FormatException ex)
{
    throw new InvalidOperationException("Configure Cnic:Key as a Base64-encoded 32-byte key.", ex);
}

// Browser origins are an explicit deployment setting; never use wildcard origins with cookies.
var configuredOrigins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? [];
var allowedOrigins = builder.Environment.IsDevelopment()
    ? configuredOrigins.Concat(new[] { "http://localhost:3000", "http://localhost:5173", "http://localhost:5174" }).Distinct().ToArray()
    : configuredOrigins;
if (allowedOrigins.Length == 0)
    throw new InvalidOperationException("Configure Cors:AllowedOrigins with the exact HTTPS frontend origin(s) before deployment.");
if (!builder.Environment.IsDevelopment() && allowedOrigins.Any(origin =>
        !Uri.TryCreate(origin, UriKind.Absolute, out var parsedOrigin)
        || parsedOrigin.Scheme != Uri.UriSchemeHttps
        || parsedOrigin.AbsolutePath != "/"
        || !string.IsNullOrEmpty(parsedOrigin.Query)
        || !string.IsNullOrEmpty(parsedOrigin.Fragment)))
    throw new InvalidOperationException("Every production Cors:AllowedOrigins entry must be an exact HTTPS origin without a path, query, or fragment.");
builder.Services.AddCors(opt =>
{
    opt.AddPolicy("Web", p => p
        .WithOrigins(allowedOrigins)
        .AllowAnyHeader()
        .AllowAnyMethod()
        .AllowCredentials());
});

builder.Services.AddAntiforgery(options =>
{
    options.HeaderName = "X-CSRF-TOKEN";
    options.Cookie.Name = "SecurePay.csrf";
    options.Cookie.HttpOnly = true;
    options.Cookie.SecurePolicy = builder.Environment.IsDevelopment()
        ? CookieSecurePolicy.SameAsRequest
        : CookieSecurePolicy.Always;
    options.Cookie.SameSite = SameSiteMode.Lax;
    options.Cookie.Path = "/api";
});

builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.AddPolicy("auth", context => RateLimitPartition.GetFixedWindowLimiter(
        context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        _ => new FixedWindowRateLimiterOptions
        {
            PermitLimit = 10,
            Window = TimeSpan.FromMinutes(1),
            QueueLimit = 0,
            AutoReplenishment = true
        }));
});

// Database
var connectionString = builder.Configuration.GetConnectionString("DefaultConnection")
    ?? throw new InvalidOperationException("Configure ConnectionStrings:DefaultConnection.");
var sqliteConnection = new SqliteConnectionStringBuilder(connectionString);
if (!builder.Environment.IsDevelopment() && !Path.IsPathRooted(sqliteConnection.DataSource))
    throw new InvalidOperationException("Production ConnectionStrings:DefaultConnection must point to an absolute path on persistent storage.");
if (!Path.IsPathRooted(sqliteConnection.DataSource))
    sqliteConnection.DataSource = Path.Combine(builder.Environment.ContentRootPath, sqliteConnection.DataSource);
builder.Services.AddDbContext<AppDbContext>(opt =>
    opt.UseSqlite(sqliteConnection.ConnectionString));

// Services
builder.Services.AddScoped<EncryptionService>();
builder.Services.AddScoped<JwtService>();
builder.Services.AddScoped<FraudService>();
builder.Services.AddScoped<StatementService>();
builder.Services.AddScoped<SpendingAlertService>();
builder.Services.AddScoped<IAccountCancellationService, AccountCancellationService>();
builder.Services.AddSingleton<CategorizationService>();

// JWT Auth
builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(opt =>
    {
        opt.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidateAudience = true,
            ValidateLifetime = true,
            ValidateIssuerSigningKey = true,
            ValidIssuer = builder.Configuration["Jwt:Issuer"],
            ValidAudience = builder.Configuration["Jwt:Audience"],
            IssuerSigningKey = new SymmetricSecurityKey(
                Encoding.UTF8.GetBytes(jwtKey))
        };
        opt.Events = new JwtBearerEvents
        {
            OnMessageReceived = context =>
            {
                if (string.IsNullOrEmpty(context.Token))
                    context.Token = context.Request.Cookies["SecurePay.Session"];
                return Task.CompletedTask;
            },
            OnTokenValidated = async context =>
            {
                var claim = context.Principal?.FindFirstValue(ClaimTypes.NameIdentifier);
                if (!Guid.TryParse(claim, out var userId))
                {
                    context.Fail("Invalid session.");
                    return;
                }

                var db = context.HttpContext.RequestServices.GetRequiredService<AppDbContext>();
                var isActive = await db.Users.AsNoTracking().AnyAsync(
                    user => user.Id == userId && !user.IsDeleted,
                    context.HttpContext.RequestAborted);
                if (!isActive)
                    context.Fail("Invalid session.");
            }
        };
    });

builder.Services.AddAuthorization(options =>
{
    // New API actions require authentication by default. Public auth endpoints opt out explicitly.
    options.FallbackPolicy = new AuthorizationPolicyBuilder()
        .RequireAuthenticatedUser()
        .Build();
});
builder.Services.AddControllers();
builder.Services.AddOpenApi(); // <-- YEHI SAHI HAI .NET 10 ME

var app = builder.Build();

if (!app.Environment.IsDevelopment()) app.UseHsts();

// Development may migrate automatically. Production schema changes belong in a controlled release step.
if (app.Environment.IsDevelopment() || builder.Configuration.GetValue<bool>("Database:ApplyMigrationsAtStartup"))
{
    using var scope = app.Services.CreateScope();
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    db.Database.Migrate();
}

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi().AllowAnonymous();
}

app.UseCors("Web");
app.UseRateLimiter();
app.UseAuthentication();
app.Use(async (context, next) =>
{
    if (context.Request.Path.StartsWithSegments("/api"))
    {
        context.Response.Headers.CacheControl = "no-store, no-cache, max-age=0";
        context.Response.Headers.Pragma = "no-cache";
        context.Response.Headers["X-Content-Type-Options"] = "nosniff";
        context.Response.Headers["X-Frame-Options"] = "DENY";
        context.Response.Headers["Referrer-Policy"] = "no-referrer";
        context.Response.Headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()";
    }
    var isApiMutation = context.Request.Path.StartsWithSegments("/api")
        && !HttpMethods.IsGet(context.Request.Method)
        && !HttpMethods.IsHead(context.Request.Method)
        && !HttpMethods.IsOptions(context.Request.Method)
        && !HttpMethods.IsTrace(context.Request.Method);
    if (isApiMutation)
    {
        try
        {
            await context.RequestServices.GetRequiredService<IAntiforgery>().ValidateRequestAsync(context);
        }
        catch (AntiforgeryValidationException)
        {
            context.Response.StatusCode = StatusCodes.Status400BadRequest;
            await context.Response.WriteAsJsonAsync(new { message = "Security token is missing or expired. Refresh and try again." });
            return;
        }
    }
    await next();
});
app.UseAuthorization();
app.MapControllers();
app.Run();
