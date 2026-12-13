using System.Security.Claims;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;
using SecurePay.API.Controllers;
using SecurePay.Domain.Entities;
using SecurePay.Infrastructure.Data;
using SecurePay.Infrastructure.Services;

public sealed class BankCardFlowTests
{
    [Fact]
    public async Task CreateCard_ThenPayWithSameCard_Succeeds()
    {
        await using var connection = new SqliteConnection("Data Source=:memory:");
        await connection.OpenAsync();
        var options = new DbContextOptionsBuilder<AppDbContext>().UseSqlite(connection).Options;
        await using var db = new AppDbContext(options);
        await db.Database.EnsureCreatedAsync();

        var user = new User
        {
            Name = "Card Test User",
            Email = $"{Guid.NewGuid():N}@example.test",
            PasswordHash = "test-hash"
        };
        var account = new BankAccount
        {
            UserId = user.Id,
            AccountNumber = $"PK00-{Guid.NewGuid():N}"[..20],
            Balance = 500m,
            IsActive = true
        };
        db.Users.Add(user);
        db.BankAccounts.Add(account);
        await db.SaveChangesAsync();

        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Cnic:Key"] = Convert.ToBase64String(System.Security.Cryptography.RandomNumberGenerator.GetBytes(32))
            })
            .Build();
        var controller = new BankCardController(db, new EncryptionService(config));
        controller.ControllerContext = new ControllerContext
        {
            HttpContext = new DefaultHttpContext
            {
                User = new ClaimsPrincipal(new ClaimsIdentity(
                    [new Claim(ClaimTypes.NameIdentifier, user.Id.ToString())], "test"))
            }
        };

        var createResult = Assert.IsType<OkObjectResult>(await controller.CreateCard(new BankCardController.CreateCardRequest("Debit")));
        var cardId = Assert.IsType<Guid>(createResult.Value!.GetType().GetProperty("cardId")!.GetValue(createResult.Value));
        Assert.True(await db.BankCards.AnyAsync(card => card.Id == cardId && card.BankAccountId == account.Id));

        var payResult = await controller.PayWithCard(
            new BankCardController.PayWithCardRequest(cardId, 100m, Guid.NewGuid().ToString(), "Demo purchase"),
            new SpendingAlertService(db),
            NullLogger<BankCardController>.Instance);

        Assert.IsType<OkObjectResult>(payResult);
        Assert.Equal(400m, (await db.BankAccounts.SingleAsync(a => a.Id == account.Id)).Balance);
        Assert.Single(await db.BankTransactions.Where(tx => tx.Type == "CardPayment").ToListAsync());
    }
}
