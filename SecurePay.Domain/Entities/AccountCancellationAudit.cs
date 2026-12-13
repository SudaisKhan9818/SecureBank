using System.ComponentModel.DataAnnotations;

namespace SecurePay.Domain.Entities;

public class AccountCancellationAudit
{
    [Key]
    public Guid Id { get; set; } = Guid.NewGuid();

    // Pseudonymous identifier retained to link the event to the tombstoned user.
    public Guid CancelledUserId { get; set; }

    public DateTimeOffset CancelledAtUtc { get; set; } = DateTimeOffset.UtcNow;

    public int AffectedAccountCount { get; set; }
}
