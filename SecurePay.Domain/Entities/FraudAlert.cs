using System.ComponentModel.DataAnnotations;

namespace SecurePay.Domain.Entities;

public class FraudAlert
{
    [Key] public Guid Id { get; set; } = Guid.NewGuid();
    public Guid UserId { get; set; }
    public Guid? TransactionId { get; set; }
    [Required, MaxLength(30)] public string AlertType { get; set; } = "";
    [Required, MaxLength(20)] public string Severity { get; set; } = "";
    [Required, MaxLength(500)] public string Message { get; set; } = "";
    public bool IsRead { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}
