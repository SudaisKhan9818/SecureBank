using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using SecurePay.Domain.Entities;
using SecurePay.Infrastructure.Data;
using SecurePay.Infrastructure.Services;

public sealed class AccountCancellationTests
{
    [Fact]
    public async Task CancelAsync_NonZeroBalance_LeavesAccountAndUserUntouched()
    {
        await using var connection = new SqliteConnection("Data Source=:memory:");
        await connection.OpenAsync();
        var options = new DbContextOptionsBuilder<AppDbContext>().UseSqlite(connection).Options;
        await using var db = new AppDbContext(options);
        await db.Database.EnsureCreatedAsync();
        var (user, account) = await SeedAccount(db, 12.50m);

        var result = await new AccountCancellationService(db).CancelAsync(user.Id, CancellationToken.None);

        Assert.Equal(AccountCancellationResult.BalanceNotZero, result);
        Assert.False((await db.Users.SingleAsync(u => u.Id == user.Id)).IsDeleted);
        Assert.True((await db.BankAccounts.SingleAsync(a => a.Id == account.Id)).IsActive);
        Assert.Empty(await db.AccountCancellationAudits.ToListAsync());
    }

    [Fact]
    public async Task CancelAsync_PendingTransaction_BlocksCancellation()
    {
        await using var connection = new SqliteConnection("Data Source=:memory:");
        await connection.OpenAsync();
        var options = new DbContextOptionsBuilder<AppDbContext>().UseSqlite(connection).Options;
        await using var db = new AppDbContext(options);
        await db.Database.EnsureCreatedAsync();
        var (user, account) = await SeedAccount(db, 0m);
        db.BankTransactions.Add(new BankTransaction
        {
            FromAccountId = account.Id,
            Amount = 10m,
            Type = "Withdrawal",
            Status = "Pending",
            IdempotencyKey = Guid.NewGuid().ToString()
        });
        await db.SaveChangesAsync();

        var result = await new AccountCancellationService(db).CancelAsync(user.Id, CancellationToken.None);

        Assert.Equal(AccountCancellationResult.PendingTransactions, result);
        Assert.False((await db.Users.SingleAsync(u => u.Id == user.Id)).IsDeleted);
        Assert.Empty(await db.AccountCancellationAudits.ToListAsync());
    }

    [Fact]
    public async Task CancelAsync_ActiveCard_BlocksCancellation()
    {
        await using var connection = new SqliteConnection("Data Source=:memory:");
        await connection.OpenAsync();
        var options = new DbContextOptionsBuilder<AppDbContext>().UseSqlite(connection).Options;
        await using var db = new AppDbContext(options);
        await db.Database.EnsureCreatedAsync();
        var (user, account) = await SeedAccount(db, 0m);
        db.BankCards.Add(new BankCard
        {
            BankAccountId = account.Id,
            CardNumberEncrypted = "test-ciphertext",
            Last4Digits = "1234",
            CardHolderName = user.Name,
            CardType = "Debit",
            IsActive = true
        });
        await db.SaveChangesAsync();

        var result = await new AccountCancellationService(db).CancelAsync(user.Id, CancellationToken.None);

        Assert.Equal(AccountCancellationResult.ActiveCards, result);
        Assert.False((await db.Users.SingleAsync(u => u.Id == user.Id)).IsDeleted);
        Assert.Empty(await db.AccountCancellationAudits.ToListAsync());
    }

    [Fact]
    public async Task CancelAsync_ZeroBalanceAndNoBlockers_SoftDeletesAndAnonymizes()
    {
        await using var connection = new SqliteConnection("Data Source=:memory:");
        await connection.OpenAsync();
        var options = new DbContextOptionsBuilder<AppDbContext>().UseSqlite(connection).Options;
        await using var db = new AppDbContext(options);
        await db.Database.EnsureCreatedAsync();
        var (user, account) = await SeedAccount(db, 0m);
        var originalEmail = user.Email;
        var card = new BankCard
        {
            BankAccountId = account.Id,
            CardNumberEncrypted = "test-ciphertext",
            Last4Digits = "1234",
            CardHolderName = user.Name,
            CardType = "Debit",
            IsActive = false,
            ClosedAt = DateTime.UtcNow
        };
        var ledger = new BankTransaction
        {
            FromAccountId = account.Id,
            Amount = 5m,
            Type = "CardPayment",
            Status = "Success",
            Description = "Private merchant detail",
            MerchantName = "Private merchant",
            IdempotencyKey = Guid.NewGuid().ToString()
        };
        db.BankCards.Add(card);
        db.BankTransactions.Add(ledger);
        db.BillReminders.Add(new BillReminder { UserId = user.Id, Title = "Private reminder" });
        await db.SaveChangesAsync();

        var result = await new AccountCancellationService(db).CancelAsync(user.Id, CancellationToken.None);

        Assert.Equal(AccountCancellationResult.Cancelled, result);
        var cancelledUser = await db.Users.SingleAsync(u => u.Id == user.Id);
        Assert.True(cancelledUser.IsDeleted);
        Assert.Equal("Cancelled Account", cancelledUser.Name);
        Assert.Null(cancelledUser.CnicEncrypted);
        Assert.Null(cancelledUser.Phone);
        Assert.NotEqual(originalEmail, cancelledUser.Email);
        var cancelledAccount = await db.BankAccounts.SingleAsync(a => a.Id == account.Id);
        Assert.False(cancelledAccount.IsActive);
        Assert.Equal(0m, cancelledAccount.Balance);
        var cancelledCard = await db.BankCards.SingleAsync(c => c.Id == card.Id);
        Assert.False(cancelledCard.IsActive);
        Assert.Equal(string.Empty, cancelledCard.CardNumberEncrypted);
        Assert.Equal(string.Empty, cancelledCard.Last4Digits);
        var retainedLedger = await db.BankTransactions.SingleAsync(t => t.Id == ledger.Id);
        Assert.Equal("Account activity retained for ledger history", retainedLedger.Description);
        Assert.Null(retainedLedger.MerchantName);
        Assert.Empty(await db.BillReminders.ToListAsync());
        var audit = await db.AccountCancellationAudits.SingleAsync();
        Assert.Equal(user.Id, audit.CancelledUserId);
        Assert.Equal(1, audit.AffectedAccountCount);
    }

    private static async Task<(User User, BankAccount Account)> SeedAccount(AppDbContext db, decimal balance)
    {
        var user = new User
        {
            Name = "Test User",
            Email = $"{Guid.NewGuid():N}@example.test",
            PasswordHash = "test-hash",
            CnicEncrypted = "test-ciphertext",
            Phone = "0000000000"
        };
        var account = new BankAccount
        {
            UserId = user.Id,
            AccountNumber = $"PK00-{Guid.NewGuid():N}"[..20],
            Balance = balance,
            IsActive = true
        };
        db.Users.Add(user);
        db.BankAccounts.Add(account);
        await db.SaveChangesAsync();
        return (user, account);
    }
}
