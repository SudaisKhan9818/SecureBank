using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using SecurePay.Domain.Entities;
using SecurePay.Infrastructure.Data;
using SecurePay.Infrastructure.Services;

public sealed class SpendingFeatureTests
{
    [Theory]
    [InlineData("K-Electric bill", null, TransactionCategory.Bills)]
    [InlineData("Lunch", "Foodpanda", TransactionCategory.Food)]
    [InlineData("Shopping", "Daraz", TransactionCategory.Shopping)]
    [InlineData("Unknown", null, TransactionCategory.Other)]
    public void AutoCategorize_MapsKnownKeywords(string description, string? merchant, TransactionCategory expected)
    {
        Assert.Equal(expected, new CategorizationService().AutoCategorize(description, merchant, 20));
    }

    [Theory]
    [InlineData("Food", true)]
    [InlineData("Transfer", true)]
    [InlineData("99", false)]
    [InlineData("1", false)]
    [InlineData("Unknown", false)]
    public void IsValid_OnlyAcceptsNamedCategories(string category, bool expected)
    {
        Assert.Equal(expected, CategorizationService.IsValid(category));
    }

    [Fact]
    public async Task MonthlySummary_ReturnsScopedTotalsAndEmptyMonthText()
    {
        await using var connection = new SqliteConnection("Data Source=:memory:"); await connection.OpenAsync();
        var options = new DbContextOptionsBuilder<AppDbContext>().UseSqlite(connection).Options;
        await using var db = new AppDbContext(options); await db.Database.EnsureCreatedAsync();
        var (user, account) = await SeedAccount(db);
        db.BankTransactions.Add(new BankTransaction { FromAccountId = account.Id, Amount = 300, Type = "BillPayment", Status = "Completed", Category = "Bills", Description = "Electricity", IdempotencyKey = Guid.NewGuid().ToString(), CreatedAt = new DateTime(2026, 12, 4) });
        db.BankTransactions.Add(new BankTransaction { ToAccountId = account.Id, Amount = 500, Type = "Deposit", Status = "Success", Category = "Income", Description = "Salary", IdempotencyKey = Guid.NewGuid().ToString(), CreatedAt = new DateTime(2026, 12, 5) });
        await db.SaveChangesAsync();
        var summary = await new StatementService(db).GetMonthlySummary(user.Id, 2026, 12);
        Assert.Equal(500m, (decimal)summary.GetType().GetProperty("TotalIncome")!.GetValue(summary)!);
        Assert.Equal(300m, (decimal)summary.GetType().GetProperty("TotalSpent")!.GetValue(summary)!);
        var empty = await new StatementService(db).GetMonthlySummary(user.Id, 2026, 11);
        Assert.Equal("Is mahine koi transaction nahi hua.", (string)empty.GetType().GetProperty("SummaryTextUrduRoman")!.GetValue(empty)!);
    }

    [Fact]
    public async Task SpendingAlerts_FlagsLargeTransactionAndKeepsOwnership()
    {
        await using var connection = new SqliteConnection("Data Source=:memory:"); await connection.OpenAsync();
        var options = new DbContextOptionsBuilder<AppDbContext>().UseSqlite(connection).Options;
        await using var db = new AppDbContext(options); await db.Database.EnsureCreatedAsync();
        var (user, account) = await SeedAccount(db);
        for (var i = 0; i < 5; i++) db.BankTransactions.Add(new BankTransaction { FromAccountId = account.Id, Amount = 100, Type = "Transfer", Status = "Completed", IdempotencyKey = Guid.NewGuid().ToString(), CreatedAt = DateTime.UtcNow.AddDays(-i - 1) });
        for (var i = 0; i < 5; i++) db.BankTransactions.Add(new BankTransaction { ToAccountId = account.Id, Amount = 10000, Type = "Deposit", Status = "Completed", IdempotencyKey = Guid.NewGuid().ToString(), CreatedAt = DateTime.UtcNow.AddDays(-i - 10) });
        await db.SaveChangesAsync();
        var candidate = new BankTransaction { FromAccountId = account.Id, Amount = 600, Type = "Transfer", Status = "Completed", IdempotencyKey = Guid.NewGuid().ToString(), CreatedAt = DateTime.UtcNow };
        var alerts = await new SpendingAlertService(db).AnalyzeTransaction(user.Id, candidate);
        Assert.Contains(alerts, a => a.AlertType == "HighAmount" && a.Severity == "High" && a.UserId == user.Id);
    }

    [Fact]
    public async Task SpendingAlerts_FlagsVelocityAfterFiveRecentTransactions()
    {
        await using var connection = new SqliteConnection("Data Source=:memory:"); await connection.OpenAsync();
        var options = new DbContextOptionsBuilder<AppDbContext>().UseSqlite(connection).Options;
        await using var db = new AppDbContext(options); await db.Database.EnsureCreatedAsync();
        var (user, account) = await SeedAccount(db);
        var candidateTime = new DateTime(2026, 12, 10, 12, 0, 0, DateTimeKind.Utc);
        for (var i = 1; i <= 5; i++)
            db.BankTransactions.Add(new BankTransaction { FromAccountId = account.Id, Amount = 10, Type = "CardPayment", Status = "Success", IdempotencyKey = Guid.NewGuid().ToString(), CreatedAt = candidateTime.AddMinutes(-i) });
        await db.SaveChangesAsync();

        var candidate = new BankTransaction { FromAccountId = account.Id, Amount = 10, Type = "CardPayment", Status = "Success", IdempotencyKey = Guid.NewGuid().ToString(), CreatedAt = candidateTime };
        var alerts = await new SpendingAlertService(db).AnalyzeTransaction(user.Id, candidate);

        Assert.Contains(alerts, alert => alert.AlertType == "RapidVelocity");
    }

    [Fact]
    public async Task SpendingAlerts_FlagsTransactionsBetweenTwoAndFiveAm()
    {
        await using var connection = new SqliteConnection("Data Source=:memory:"); await connection.OpenAsync();
        var options = new DbContextOptionsBuilder<AppDbContext>().UseSqlite(connection).Options;
        await using var db = new AppDbContext(options); await db.Database.EnsureCreatedAsync();
        var (user, account) = await SeedAccount(db);
        var candidate = new BankTransaction { FromAccountId = account.Id, Amount = 10, Type = "CardPayment", Status = "Success", IdempotencyKey = Guid.NewGuid().ToString(), CreatedAt = new DateTime(2026, 12, 10, 3, 30, 0, DateTimeKind.Utc) };

        var alerts = await new SpendingAlertService(db).AnalyzeTransaction(user.Id, candidate);

        Assert.Contains(alerts, alert => alert.AlertType == "UnusualTime");
    }

    [Fact]
    public async Task SpendingAlerts_NewMerchantSearchesAllUserHistory()
    {
        await using var connection = new SqliteConnection("Data Source=:memory:"); await connection.OpenAsync();
        var options = new DbContextOptionsBuilder<AppDbContext>().UseSqlite(connection).Options;
        await using var db = new AppDbContext(options); await db.Database.EnsureCreatedAsync();
        var (user, account) = await SeedAccount(db);
        var now = new DateTime(2026, 12, 10, 12, 0, 0, DateTimeKind.Utc);
        for (var i = 0; i < 31; i++)
            db.BankTransactions.Add(new BankTransaction
            {
                FromAccountId = account.Id,
                Amount = 100,
                Type = "CardPayment",
                Status = "Success",
                MerchantName = i == 30 ? "Old Shop" : $"Other Shop {i}",
                IdempotencyKey = Guid.NewGuid().ToString(),
                CreatedAt = now.AddDays(-i - 1)
            });
        await db.SaveChangesAsync();

        var knownMerchant = new BankTransaction { FromAccountId = account.Id, Amount = 12000, Type = "CardPayment", Status = "Success", MerchantName = "Old Shop", IdempotencyKey = Guid.NewGuid().ToString(), CreatedAt = now };
        var knownAlerts = await new SpendingAlertService(db).AnalyzeTransaction(user.Id, knownMerchant);
        var newMerchant = new BankTransaction { FromAccountId = account.Id, Amount = 12000, Type = "CardPayment", Status = "Success", MerchantName = "New Shop", IdempotencyKey = Guid.NewGuid().ToString(), CreatedAt = now };
        var newAlerts = await new SpendingAlertService(db).AnalyzeTransaction(user.Id, newMerchant);

        Assert.DoesNotContain(knownAlerts, alert => alert.AlertType == "NewMerchant");
        Assert.Contains(newAlerts, alert => alert.AlertType == "NewMerchant");
    }

    [Fact]
    public async Task SpendingAlerts_NormalTransactionCreatesNoAlerts()
    {
        await using var connection = new SqliteConnection("Data Source=:memory:"); await connection.OpenAsync();
        var options = new DbContextOptionsBuilder<AppDbContext>().UseSqlite(connection).Options;
        await using var db = new AppDbContext(options); await db.Database.EnsureCreatedAsync();
        var (user, account) = await SeedAccount(db);
        var candidate = new BankTransaction { FromAccountId = account.Id, Amount = 10, Type = "CardPayment", Status = "Success", IdempotencyKey = Guid.NewGuid().ToString(), CreatedAt = new DateTime(2026, 12, 10, 12, 0, 0, DateTimeKind.Utc) };

        var alerts = await new SpendingAlertService(db).AnalyzeTransaction(user.Id, candidate);

        Assert.Empty(alerts);
    }

    private static async Task<(User User, BankAccount Account)> SeedAccount(AppDbContext db)
    {
        var user = new User { Name = "Test", Email = $"{Guid.NewGuid()}@example.test", PasswordHash = "hash" };
        var account = new BankAccount { User = user, AccountNumber = $"SP-{Guid.NewGuid():N}" };
        db.Users.Add(user); db.BankAccounts.Add(account); await db.SaveChangesAsync(); return (user, account);
    }
}
