using Microsoft.EntityFrameworkCore;
using SecurePay.Infrastructure.Data;

namespace SecurePay.Infrastructure.Services;

public sealed class StatementService(AppDbContext db)
{
    public async Task<object> GetMonthlySummary(Guid userId, int year, int month)
    {
        var start = new DateTime(year, month, 1, 0, 0, 0, DateTimeKind.Utc);
        var end = start.AddMonths(1);
        var monthly = db.BankTransactions.AsNoTracking().Where(t =>
            (t.Status == "Completed" || t.Status == "Success")
            && t.CreatedAt >= start && t.CreatedAt < end
            && ((t.FromAccount != null && t.FromAccount.UserId == userId)
                || (t.ToAccount != null && t.ToAccount.UserId == userId)));
        var incomeTransactions = monthly.Where(t => t.ToAccount != null && t.ToAccount.UserId == userId);
        var spendingTransactions = monthly.Where(t => t.ToAccount == null || t.ToAccount.UserId != userId);

        var income = await incomeTransactions.SumAsync(t => t.Amount);
        var spent = await spendingTransactions.SumAsync(t => t.Amount);
        var transactionCount = await monthly.CountAsync();
        var spendingCount = await spendingTransactions.CountAsync();
        var averageSpendingTransaction = await spendingTransactions.AverageAsync(t => (double?)t.Amount) ?? 0d;
        var dailyAverage = Math.Round((decimal)averageSpendingTransaction * spendingCount / DateTime.DaysInMonth(year, month), 2);

        var categories = await spendingTransactions
            .GroupBy(t => t.Category ?? "Other")
            .Select(g => new { Category = g.Key, Amount = g.Sum(t => t.Amount), Count = g.Count() })
            .OrderByDescending(g => g.Amount)
            .ToListAsync();
        var topMerchant = await spendingTransactions
            .GroupBy(t => t.MerchantName ?? t.Description)
            .Select(g => new { Merchant = g.Key, Amount = g.Sum(t => t.Amount) })
            .OrderByDescending(g => g.Amount)
            .Select(g => g.Merchant)
            .FirstOrDefaultAsync();
        var largest = await monthly.MaxAsync(t => (decimal?)t.Amount) ?? 0m;

        var top = categories.FirstOrDefault();
        var empty = transactionCount == 0;
        return new
        {
            TotalIncome = income,
            TotalSpent = spent,
            Net = income - spent,
            TransactionCount = transactionCount,
            TopCategory = top?.Category,
            TopCategoryAmount = top?.Amount ?? 0,
            TopMerchant = topMerchant,
            LargestTransaction = largest,
            DailyAverage = dailyAverage,
            CategoryBreakdown = categories,
            SummaryTextEn = empty ? "No transactions this month." : $"You spent Rs {spent:N0} this month, mostly on {top?.Category} (Rs {top?.Amount:N0}). Your income was Rs {income:N0}.",
            SummaryTextUrduRoman = empty ? "Is mahine koi transaction nahi hua." : $"Is mahine aapne Rs {spent:N0} kharcha kiya, sab se zyada Rs {top?.Amount:N0} {top?.Category} par. Aapki income Rs {income:N0} thi."
        };
    }
}
