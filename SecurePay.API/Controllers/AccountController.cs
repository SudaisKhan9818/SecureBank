using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SecurePay.Infrastructure.Services;

namespace SecurePay.API.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public sealed class AccountController(IAccountCancellationService cancellationService) : ControllerBase
{
    /// <summary>Cancels the authenticated demo account after balance and pending-activity checks.</summary>
    [HttpDelete("me")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> CancelMyAccount(CancellationToken cancellationToken)
    {
        var userIdValue = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (!Guid.TryParse(userIdValue, out var userId))
            return Unauthorized();

        var result = await cancellationService.CancelAsync(userId, cancellationToken);
        switch (result)
        {
            case AccountCancellationResult.UserNotFound:
                return NotFound();
            case AccountCancellationResult.BalanceNotZero:
                return BadRequest(new { message = "Please withdraw all funds first. Balance must be 0 to cancel account." });
            case AccountCancellationResult.PendingTransactions:
                return Conflict(new { message = "Please complete or cancel pending transactions first." });
            case AccountCancellationResult.ActiveCards:
                return Conflict(new { message = "Please close all active cards first." });
            case AccountCancellationResult.Cancelled:
                var isDevelopment = HttpContext.RequestServices.GetRequiredService<IWebHostEnvironment>().IsDevelopment();
                Response.Cookies.Delete("SecurePay.Session", new CookieOptions
                {
                    HttpOnly = true,
                    Secure = !isDevelopment,
                    SameSite = SameSiteMode.Lax,
                    Path = "/api"
                });
                return NoContent();
            default:
                return StatusCode(StatusCodes.Status500InternalServerError);
        }
    }
}
