using Microsoft.EntityFrameworkCore;
using SecurePay.Domain.Entities;
using SecurePay.Infrastructure.Data;

namespace SecurePay.Infrastructure.Services;

public sealed class SpendingAlertService(AppDbContext db)
{
    public async Task<List<FraudAlert>> AnalyzeTransaction(Guid userId, BankTransaction tx)
    {
        var ownedHistory = db.BankTransactions.AsNoTracking().Where(t =>
            (t.FromAccount != null && t.FromAccount.UserId == userId)
            || (t.ToAccount != null && t.ToAccount.UserId == userId));
        var completedHistory = ownedHistory.Where(t => t.Id != tx.Id && (t.Status == "Completed" || t.Status == "Success"));
        var outgoingHistory = completedHistory.Where(t => t.FromAccount != null && t.FromAccount.UserId == userId);
        var alerts = new List<FraudAlert>();
        FraudAlert Make(string type, string severity, string message) => new()
        {
            UserId = userId,
            TransactionId = tx.Id,
            AlertType = type,
            Severity = severity,
            Message = message
        };

        var isOutgoing = tx.FromAccountId.HasValue
            && await db.BankAccounts.AnyAsync(a => a.Id == tx.FromAccountId.Value && a.UserId == userId);
        if (isOutgoing)
        {
            var recentOutgoing = outgoingHistory.OrderByDescending(t => t.CreatedAt).Take(30);
            var recentOutgoingCount = await recentOutgoing.CountAsync();
            if (recentOutgoingCount >= 5)
            {
                var averageOutgoing = await recentOutgoing.AverageAsync(t => (double?)t.Amount) ?? 0d;
                if ((double)tx.Amount > averageOutgoing * 3)
                    alerts.Add(Make("HighAmount", "High", "This transaction is much larger than your usual amount. Kya ye aapne ki hai?"));
            }
        }

        var recentTransactionCount = await completedHistory.CountAsync(t =>
            t.CreatedAt >= tx.CreatedAt.AddMinutes(-10) && t.CreatedAt <= tx.CreatedAt);
        if (recentTransactionCount >= 5)
            alerts.Add(Make("RapidVelocity", "Medium", "More than five transactions happened in ten minutes. Check karein."));

        if (tx.CreatedAt.Hour is >= 2 and < 5)
            alerts.Add(Make("UnusualTime", "Low", "A transaction happened late at night. Raat ki activity check karein."));

        if (!string.IsNullOrWhiteSpace(tx.MerchantName) && tx.Amount > 10000)
        {
            var merchant = tx.MerchantName.Trim().ToUpper();
            var merchantSeenBefore = await ownedHistory.AnyAsync(t => t.Id != tx.Id
                && t.MerchantName != null
                && t.MerchantName.ToUpper() == merchant);
            if (!merchantSeenBefore)
                alerts.Add(Make("NewMerchant", "Medium", "This is a new merchant for you. Naye merchant ki transaction check karein."));
        }

        return alerts;
    }
}
