using SecurePay.Domain.Entities;

namespace SecurePay.Infrastructure.Services;

public sealed class CategorizationService
{
    private static readonly string[] AllowedCategories =
    ["Food", "Shopping", "Bills", "Transport", "Health", "Entertainment", "Transfer", "Income", "Other"];

    private static readonly (TransactionCategory Category, string[] Terms)[] Rules =
    [
        (TransactionCategory.Bills, ["KElectric", "K-Electric", "WAPDA", "PTCL", "Jazz", "Zong"]),
        (TransactionCategory.Food, ["Foodpanda", "KFC", "McDonalds", "Restaurant", "Cafe"]),
        (TransactionCategory.Shopping, ["Daraz", "Metro", "Carrefour", "Mall"]),
        (TransactionCategory.Transport, ["Uber", "Careem", "Petrol", "Bykea"]),
        (TransactionCategory.Health, ["Hospital", "Pharmacy", "Clinic"]),
        (TransactionCategory.Entertainment, ["Netflix", "Cinema", "Game"]),
        (TransactionCategory.Income, ["Salary", "Freelance", "Received"])
    ];

    public TransactionCategory AutoCategorize(string? description, string? merchantName, decimal amount)
    {
        var text = $"{description} {merchantName}";
        var match = Rules.FirstOrDefault(rule => rule.Terms.Any(term => text.Contains(term, StringComparison.OrdinalIgnoreCase)));
        if (match.Terms is not null) return match.Category;
        return TransactionCategory.Other;
    }

    public static bool IsValid(string? category)
    {
        if (string.IsNullOrWhiteSpace(category)) return false;

        var normalized = category.Trim();
        return Enum.TryParse<TransactionCategory>(normalized, true, out var parsed)
            && Enum.IsDefined(parsed)
            && AllowedCategories.Contains(normalized, StringComparer.OrdinalIgnoreCase);
    }
}
