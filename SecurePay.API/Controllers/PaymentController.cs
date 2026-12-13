using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using SecurePay.API.DTOs;
using SecurePay.Domain.Entities;
using SecurePay.Infrastructure.Data;
using SecurePay.Infrastructure.Services;

namespace SecurePay.API.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class PaymentController : ControllerBase
{
    private readonly AppDbContext _db;
    private readonly FraudService _fraud;
    public PaymentController(AppDbContext db, FraudService fraud)
    {
        _db = db; _fraud = fraud;
    }

    private Guid CurrentUserId => Guid.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);

    [HttpPost("pay")]
    public async Task<IActionResult> Pay(CreatePaymentDto dto)
    {
        if (dto.Amount <= 0) return BadRequest(new { message = "Amount must be greater than 0" });
        if (string.IsNullOrWhiteSpace(dto.IdempotencyKey)) return BadRequest(new { message = "IdempotencyKey is required" });

        // 1. IDEMPOTENCY CHECK - Agar ye key pehle use hui to wahi purana payment wapas do, naya mat banao
        var existing = await _db.Payments.Include(p => p.Invoice).FirstOrDefaultAsync(p => p.IdempotencyKey == dto.IdempotencyKey);
        if (existing != null)
        {
            if (existing.Invoice.UserId != CurrentUserId || existing.InvoiceId != dto.InvoiceId || existing.Amount != dto.Amount)
                return Conflict(new { message = "Idempotency key has already been used" });
            return Ok(new { Message = "Duplicate request - returning old payment", Payment = existing });
        }

        // 2. Invoice check - Sirf apna invoice pay kar sakte ho
        var invoice = await _db.Invoices.FirstOrDefaultAsync(i => i.Id == dto.InvoiceId && i.UserId == CurrentUserId);
        if (invoice == null) return NotFound("Invoice nahi mili.");

        // 3. FRAUD CHECK
        var (isFraud, reason) = await _fraud.CheckAsync(CurrentUserId, invoice, dto.Amount);
        if (isFraud)
        {
            var blocked = new Payment
            {
                InvoiceId = invoice.Id,
                Amount = dto.Amount,
                IdempotencyKey = dto.IdempotencyKey,
                Status = "BlockedFraud",
                FailureReason = reason
            };
            _db.Payments.Add(blocked);
            await _db.SaveChangesAsync();
            return BadRequest(new { Message = "Payment BLOCKED by Fraud Service", Reason = reason, Payment = blocked });
        }

        // 4. Amount match hona chahiye
        if (dto.Amount != invoice.Amount)
            return BadRequest("Amount invoice se match nahi ho raha.");

        // 5. Atomically mark unpaid invoice paid to block concurrent retries.
        await using var transaction = await _db.Database.BeginTransactionAsync();
        var changed = await _db.Invoices
            .Where(i => i.Id == invoice.Id && i.UserId == CurrentUserId && i.Status != "Paid")
            .ExecuteUpdateAsync(update => update.SetProperty(i => i.Status, "Paid"));
        if (changed == 0)
        {
            await transaction.RollbackAsync();
            return Conflict(new { message = "Invoice has already been paid" });
        }

        var payment = new Payment
        {
            InvoiceId = invoice.Id,
            Amount = dto.Amount,
            IdempotencyKey = dto.IdempotencyKey,
            Status = "Success"
        };
        _db.Payments.Add(payment);
        await _db.SaveChangesAsync();
        await transaction.CommitAsync();

        return Ok(new { Message = "Payment Successful", Payment = payment });
    }

    [HttpGet("my")]
    public async Task<IActionResult> MyPayments()
    {
        var payments = await _db.Payments
            .Include(p => p.Invoice)
            .Where(p => p.Invoice.UserId == CurrentUserId)
            .OrderByDescending(p => p.CreatedAt)
            .ToListAsync();
        return Ok(payments);
    }
}
