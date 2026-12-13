using System.ComponentModel.DataAnnotations;

namespace SecurePay.Domain.Entities;

public class Payment
{
    public Guid Id { get; set; } = Guid.NewGuid();

    public Guid InvoiceId { get; set; }
    public Invoice Invoice { get; set; } = null!;

    public decimal Amount { get; set; }

    // YEHI HAI IDEMPOTENCY KEY - Double payment rokne ke liye
    // Har payment ki ye key UNIQUE hogi
    [Required, MaxLength(100)]
    public string IdempotencyKey { get; set; } = string.Empty;

    [Required, MaxLength(20)]
    public string Status { get; set; } = "Pending"; // Success, Failed, BlockedFraud

    public string? FailureReason { get; set; }

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}
