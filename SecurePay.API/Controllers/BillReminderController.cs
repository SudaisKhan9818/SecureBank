using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using SecurePay.Domain.Entities;
using SecurePay.Infrastructure.Data;
using SecurePay.Infrastructure.Services;

namespace SecurePay.API.Controllers;

[ApiController, Route("api/[controller]"), Authorize]
public sealed class BillReminderController(AppDbContext db) : ControllerBase
{
    private Guid UserId => Guid.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);

    [HttpPost]
    public async Task<IActionResult> Create([FromBody] BillCreateDto req)
    {
        if (string.IsNullOrWhiteSpace(req.Title) || req.Title.Length > 100 || req.Amount <= 0 || req.DueDate == default || (req.Category is not null && !CategorizationService.IsValid(req.Category))) return BadRequest(new { message = "Provide a title, positive amount, due date, and valid category" });
        var item = new BillReminder { UserId = UserId, Title = req.Title.Trim(), Amount = req.Amount, DueDate = req.DueDate, IsRecurring = req.IsRecurring, Recurrence = req.IsRecurring ? "Monthly" : "None", Category = req.Category ?? "Bills" };
        db.BillReminders.Add(item); await db.SaveChangesAsync(); return Created($"/api/BillReminder/{item.Id}", item);
    }

    [HttpGet]
    public async Task<IActionResult> List(string? status)
    {
        var now = DateTime.UtcNow.Date; var q = db.BillReminders.AsNoTracking().Where(b => b.UserId == UserId);
        q = status?.ToLowerInvariant() switch { "paid" => q.Where(b => b.IsPaid), "overdue" => q.Where(b => !b.IsPaid && b.DueDate < now), "upcoming" => q.Where(b => !b.IsPaid && b.DueDate >= now), _ => q };
        return Ok(await q.OrderBy(b => b.DueDate).ToListAsync());
    }

    [HttpPatch("{id:guid}/paid")]
    public async Task<IActionResult> MarkPaid(Guid id)
    {
        var item = await db.BillReminders.FirstOrDefaultAsync(b => b.Id == id && b.UserId == UserId); if (item == null) return NotFound();
        item.IsPaid = true; item.PaidAt = DateTime.UtcNow; await db.SaveChangesAsync(); return Ok(item);
    }

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Delete(Guid id)
    {
        var item = await db.BillReminders.FirstOrDefaultAsync(b => b.Id == id && b.UserId == UserId); if (item == null) return NotFound();
        db.Remove(item); await db.SaveChangesAsync(); return NoContent();
    }
}

public sealed record BillCreateDto(string? Title, decimal Amount, DateTime DueDate, string? Category, bool IsRecurring);
