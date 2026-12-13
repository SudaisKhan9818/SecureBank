using System.ComponentModel.DataAnnotations;

namespace SecurePay.Domain.Entities
{
    public class User
    {
        [Key]
        public Guid Id { get; set; } = Guid.NewGuid();

        [Required]
        [MaxLength(100)]
        public string Name { get; set; } = string.Empty;

        [Required]
        [MaxLength(150)]
        public string Email { get; set; } = string.Empty;

        // Password kabhi plain me nahi - Sirf Hash
        [Required]
        public string PasswordHash { get; set; } = string.Empty;

        // CNIC - PLAIN ME NAHI - Sirf Encrypted
        public string? CnicEncrypted { get; set; }

        [MaxLength(20)]
        public string? Phone { get; set; }

        // Role: User, Admin
        [MaxLength(20)]
        public string Role { get; set; } = "User";

        // Security: Kitni baar ghalat password try kiya?
        public int FailedLoginAttempts { get; set; } = 0;
        public DateTime? LockedUntil { get; set; }

        // Retain the user row for ledger/audit references after account cancellation.
        public bool IsDeleted { get; set; }

        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

        // Ek user ke bohot saare bank accounts ho sakte hain
        public ICollection<BankAccount> BankAccounts { get; set; } = new List<BankAccount>();
    }
}
