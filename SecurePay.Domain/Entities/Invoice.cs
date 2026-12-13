using System.ComponentModel.DataAnnotations;

namespace SecurePay.Domain.Entities;

public class Invoice
{
    public Guid Id { get; set; } = Guid.NewGuid();

    public Guid UserId { get; set; }
    public User User { get; set; } = null!;

    [Required, MaxLength(50)]
    public string InvoiceNumber { get; set; } = string.Empty; // INV-1001

    [Range(1, 1000000)]
    public decimal Amount { get; set; }

    [Required, MaxLength(20)]
    public string Status { get; set; } = "Pending"; // Pending, Paid, Failed

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public ICollection<Payment> Payments { get; set; } = new List<Payment>();
}
