using System.ComponentModel.DataAnnotations;

namespace SecurePay.Domain.Entities
{
    public class BankAccount
    {
        [Key]
        public Guid Id { get; set; } = Guid.NewGuid();

        // Kis user ka account hai?
        public Guid UserId { get; set; }
        public User? User { get; set; }

        // Bank Account Number - Jaise PK00-SECURE-123456
        [Required]
        [MaxLength(30)]
        public string AccountNumber { get; set; } = string.Empty;

        // Savings ya Current
        [MaxLength(20)]
        public string AccountType { get; set; } = "Savings";

        // Kitna paisa hai?
        public decimal Balance { get; set; } = 0;

        [MaxLength(10)]
        public string Currency { get; set; } = "PKR";

        // KYC Status: Pending, Approved, Rejected
        [MaxLength(20)]
        public string KycStatus { get; set; } = "Pending";

        public bool IsActive { get; set; } = true;

        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

        // Ek account ke bohot saare transactions ho sakte hain
        public ICollection<BankTransaction> Transactions { get; set; } = new List<BankTransaction>();
        public ICollection<BankCard> Cards { get; set; } = new List<BankCard>();
    }
}