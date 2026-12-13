using System.Data;
using System.Security.Cryptography;
using Microsoft.EntityFrameworkCore;
using SecurePay.Domain.Entities;
using SecurePay.Infrastructure.Data;

namespace SecurePay.Infrastructure.Services;

public sealed class AccountCancellationService(AppDbContext db) : IAccountCancellationService
{
    public async Task<AccountCancellationResult> CancelAsync(Guid userId, CancellationToken cancellationToken)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken);

        var user = await db.Users.SingleOrDefaultAsync(u => u.Id == userId, cancellationToken);
        if (user is null || user.IsDeleted)
            return AccountCancellationResult.UserNotFound;

        var accounts = await db.BankAccounts.Where(a => a.UserId == userId).ToListAsync(cancellationToken);
        if (accounts.Any(a => a.Balance != 0m))
            return AccountCancellationResult.BalanceNotZero;

        var accountIds = accounts.Select(a => a.Id).ToArray();
        var hasPendingBankTransaction = accountIds.Length > 0 && await db.BankTransactions.AnyAsync(t =>
            (t.Status == "Pending" || t.Status == "PendingBank" || t.Status == "PendingBranch")
            && ((t.FromAccountId.HasValue && accountIds.Contains(t.FromAccountId.Value))
                || (t.ToAccountId.HasValue && accountIds.Contains(t.ToAccountId.Value))), cancellationToken);
        var hasPendingLegacyPayment = await db.Payments.AnyAsync(p =>
            p.Status == "Pending" && p.Invoice.UserId == userId, cancellationToken);
        if (hasPendingBankTransaction || hasPendingLegacyPayment)
            return AccountCancellationResult.PendingTransactions;

        var hasActiveCard = accountIds.Length > 0 && await db.BankCards.AnyAsync(c =>
            accountIds.Contains(c.BankAccountId) && c.IsActive, cancellationToken);
        if (hasActiveCard)
            return AccountCancellationResult.ActiveCards;

        foreach (var account in accounts)
        {
            account.IsActive = false;
            account.KycStatus = "Cancelled";
            account.AccountNumber = $"CXL-{Convert.ToHexString(RandomNumberGenerator.GetBytes(13))}";
        }

        if (accountIds.Length > 0)
        {
            var cards = await db.BankCards.Where(c => accountIds.Contains(c.BankAccountId)).ToListAsync(cancellationToken);
            foreach (var card in cards)
            {
                card.IsActive = false;
                card.IsFrozen = true;
                card.ClosedAt ??= DateTime.UtcNow;
                card.CardNumberEncrypted = string.Empty;
                card.Last4Digits = string.Empty;
                card.CardHolderName = "Closed Account";
                card.Expiry = string.Empty;
            }

            var history = await db.BankTransactions.Where(t =>
                (t.FromAccountId.HasValue && accountIds.Contains(t.FromAccountId.Value))
                || (t.ToAccountId.HasValue && accountIds.Contains(t.ToAccountId.Value))).ToListAsync(cancellationToken);
            foreach (var item in history)
            {
                item.Description = "Account activity retained for ledger history";
                item.MerchantName = null;
                item.IpAddress = null;
                item.ExternalReferenceId = null;
                item.SourceBankName = null;
                item.SourceAccountLast4 = null;
                item.BranchName = null;
                item.WithdrawalDestinationLast4 = null;
                item.DecisionReason = null;
            }
        }

        // These are user-facing records, not the financial ledger. Remove them on cancellation.
        db.BillReminders.RemoveRange(await db.BillReminders.Where(b => b.UserId == userId).ToListAsync(cancellationToken));
        db.FraudAlerts.RemoveRange(await db.FraudAlerts.Where(a => a.UserId == userId).ToListAsync(cancellationToken));
        db.Invoices.RemoveRange(await db.Invoices.Where(i => i.UserId == userId).ToListAsync(cancellationToken));

        user.IsDeleted = true;
        user.Name = "Cancelled Account";
        user.Email = $"cancelled-{user.Id:N}@invalid.local";
        user.PasswordHash = BCrypt.Net.BCrypt.HashPassword(Convert.ToBase64String(RandomNumberGenerator.GetBytes(32)));
        user.CnicEncrypted = null;
        user.Phone = null;
        user.FailedLoginAttempts = 0;
        user.LockedUntil = null;

        db.AccountCancellationAudits.Add(new AccountCancellationAudit
        {
            CancelledUserId = user.Id,
            CancelledAtUtc = DateTimeOffset.UtcNow,
            AffectedAccountCount = accounts.Count
        });

        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return AccountCancellationResult.Cancelled;
    }
}
