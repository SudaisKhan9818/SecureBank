namespace SecurePay.API.DTOs;

public record CreateInvoiceDto(string InvoiceNumber, decimal Amount);
public record CreatePaymentDto(Guid InvoiceId, decimal Amount, string IdempotencyKey);