using Microsoft.EntityFrameworkCore;
using SecurePay.Domain.Entities;
using SecurePay.Infrastructure.Data;

namespace SecurePay.Infrastructure.Services;

public class FraudService
{
    private readonly AppDbContext _db;
    public FraudService(AppDbContext db) => _db = db;

    // Returns: (IsFraud, Reason)
    public async Task<(bool, string?)> CheckAsync(Guid userId, Invoice invoice, decimal amount)
    {
        // RULE 1: Bara Amount - 50,000 se zyada to BLOCK
        if (amount > 50000)
            return (true, "Amount exceeds 50,000 limit - Fraud blocked");

        // RULE 2: Invoice pehle se Paid hai to dobara payment BLOCK
        if (invoice.Status == "Paid")
            return (true, "Invoice already paid");

        // RULE 3: Velocity Check - 10 minute me 5 se zyada payment to BLOCK
        var tenMinAgo = DateTime.UtcNow.AddMinutes(-10);
        var recentCount = await _db.Payments
            .Where(p => p.CreatedAt >= tenMinAgo && p.Status == "Success")
            .Join(_db.Invoices, p => p.InvoiceId, i => i.Id, (p, i) => i)
            .CountAsync(i => i.UserId == userId);

        if (recentCount >= 5)
            return (true, "Too many payments in 10 minutes - Velocity fraud blocked");

        return (false, null);
    }
}