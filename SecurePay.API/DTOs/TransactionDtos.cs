namespace SecurePay.API.DTOs;

public record FundingRequestDto(
    decimal Amount,
    string? SourceType,
    string? IdempotencyKey,
    string? SourceBankName,
    string? SourceAccountNumber,
    string? ReferenceId,
    string? BranchName,
    string? Category = null,
    string? MerchantName = null);

public record CashWithdrawalRequestDto(
    decimal Amount,
    string? DestinationType,
    string? IdempotencyKey,
    string? DestinationAccountNumber,
    string? DestinationDetails,
    string? Category = null,
    string? MerchantName = null);

public record BillPaymentRequestDto(decimal Amount, string? IdempotencyKey, string? Description, string? Category = null, string? MerchantName = null);
public record TransferRequestDto(string? ToAccountNumber, decimal Amount, string? IdempotencyKey, string? Description, string? Category = null, string? MerchantName = null);
public record AdminSettlementDecisionDto(string? Reason);
