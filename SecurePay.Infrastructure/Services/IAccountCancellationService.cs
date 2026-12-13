namespace SecurePay.Infrastructure.Services;

public interface IAccountCancellationService
{
    Task<AccountCancellationResult> CancelAsync(Guid userId, CancellationToken cancellationToken);
}

public enum AccountCancellationResult
{
    Cancelled,
    UserNotFound,
    BalanceNotZero,
    PendingTransactions,
    ActiveCards
}
