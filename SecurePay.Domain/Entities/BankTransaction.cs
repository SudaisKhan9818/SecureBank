using System.ComponentModel.DataAnnotations;

namespace SecurePay.Domain.Entities
{
    public class BankTransaction
    {
        [Key]
        public Guid Id { get; set; } = Guid.NewGuid();

        // Kahan se paisa gaya? - Deposit me null ho sakta hai
        public Guid? FromAccountId { get; set; }
        public BankAccount? FromAccount { get; set; }

        // Kahan paisa aaya?
        public Guid? ToAccountId { get; set; }
        public BankAccount? ToAccount { get; set; }

        // Kitna paisa?
        public decimal Amount { get; set; }

        // Type: Deposit, Withdraw, Transfer
        [Required]
        [MaxLength(20)]
        public string Type { get; set; } = string.Empty;

        // Status: Success, Pending, Failed, Blocked
        [MaxLength(20)]
        public string Status { get; set; } = "Success";

        // Idempotency Key - Double Transfer rokne ke liye - SAB SE IMPORTANT
        [Required]
        [MaxLength(100)]
        public string IdempotencyKey { get; set; } = string.Empty;

        [MaxLength(200)]
        public string Description { get; set; } = string.Empty;

        [MaxLength(50)] public string? Category { get; set; }
        [MaxLength(100)] public string? MerchantName { get; set; }
        public bool IsRecurring { get; set; }

        // Settlement metadata is kept in typed columns so receipts never need to
        // parse free-form descriptions or expose a full external account number.
        [MaxLength(20)]
        public string? FundingMethod { get; set; }

        [MaxLength(60)]
        public string? SourceBankName { get; set; }

        [MaxLength(4)]
        public string? SourceAccountLast4 { get; set; }

        [MaxLength(50)]
        public string? ExternalReferenceId { get; set; }

        [MaxLength(100)]
        public string? BranchName { get; set; }

        [MaxLength(20)]
        public string? WithdrawalDestinationType { get; set; }

        [MaxLength(4)]
        public string? WithdrawalDestinationLast4 { get; set; }

        [MaxLength(200)]
        public string? DecisionReason { get; set; }

        public decimal? BalanceAfterSettlement { get; set; }

        public DateTime? DecisionAt { get; set; }

        public Guid? DecisionByUserId { get; set; }
        public User? DecisionByUser { get; set; }

        public DateTime? BankConfirmationAt { get; set; }
        public Guid? BankConfirmedByUserId { get; set; }
        public User? BankConfirmedByUser { get; set; }

        public DateTime? BranchApprovalAt { get; set; }
        public Guid? BranchApprovedByUserId { get; set; }
        public User? BranchApprovedByUser { get; set; }

        // Fraud check ke liye
        [MaxLength(50)]
        public string? IpAddress { get; set; }

        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    }
}
