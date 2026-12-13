using System.ComponentModel.DataAnnotations;

namespace SecurePay.Domain.Entities;

public class BillReminder
{
    [Key] public Guid Id { get; set; } = Guid.NewGuid();
    public Guid UserId { get; set; }
    [Required, MaxLength(100)] public string Title { get; set; } = "";
    [MaxLength(50)] public string Category { get; set; } = "Bills";
    public decimal Amount { get; set; }
    public DateTime DueDate { get; set; }
    public bool IsPaid { get; set; }
    public bool IsRecurring { get; set; }
    [MaxLength(20)] public string Recurrence { get; set; } = "None";
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? PaidAt { get; set; }
}
