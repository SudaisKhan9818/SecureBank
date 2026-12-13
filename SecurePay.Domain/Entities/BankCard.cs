using System.ComponentModel.DataAnnotations;

namespace SecurePay.Domain.Entities
{
    public class BankCard
    {
        [Key]
        public Guid Id { get; set; } = Guid.NewGuid();

        public Guid BankAccountId { get; set; }
        public BankAccount? BankAccount { get; set; }

        // Card Number - PLAIN ME KABHI NAHI - Sirf Encrypted save hoga
        // Example: AES-256 Encrypted String
        [Required]
        public string CardNumberEncrypted { get; set; } = string.Empty;

        // Sirf aakhri 4 digit dikhane ke liye - Jaise **** 1234
        [MaxLength(4)]
        public string Last4Digits { get; set; } = string.Empty;

        [Required]
        [MaxLength(100)]
        public string CardHolderName { get; set; } = string.Empty;

        [MaxLength(10)]
        public string Expiry { get; set; } = "12/28";

        [MaxLength(20)]
        public string CardType { get; set; } = "Debit";

        // A closed card remains in the ledger/history with IsActive=false.
        // IsFrozen blocks use temporarily without removing the card.
        public bool IsFrozen { get; set; } = false;
        public bool IsActive { get; set; } = true;

        public DateTime? ClosedAt { get; set; }

        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    }
}
