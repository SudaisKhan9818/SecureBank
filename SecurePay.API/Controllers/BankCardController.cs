using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using System.Security.Claims;
using System.Security.Cryptography;
using SecurePay.Domain.Entities;
using SecurePay.Infrastructure.Data;
using SecurePay.Infrastructure.Services;

namespace SecurePay.API.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    [Authorize]
    public class BankCardController : ControllerBase
    {
        private readonly AppDbContext _context;
        private readonly EncryptionService _encryption;
        public BankCardController(AppDbContext context, EncryptionService encryption)
        {
            _context = context;
            _encryption = encryption;
        }

        private Guid GetUserId() => Guid.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);

        public record CreateCardRequest(string CardType);
        public record PayWithCardRequest(Guid CardId, decimal Amount, string IdempotencyKey, string? Description, string? Category = null, string? MerchantName = null);

        private static string GenerateCardNumber()
        {
            var digits = new int[16];
            digits[0] = 4;
            digits[1] = 0;
            digits[2] = 0;
            digits[3] = 0;
            for (var i = 4; i < 15; i++) digits[i] = RandomNumberGenerator.GetInt32(0, 10);

            var sum = 0;
            for (var i = 0; i < 15; i++)
            {
                var digit = digits[i];
                if ((14 - i) % 2 == 0)
                {
                    digit *= 2;
                    if (digit > 9) digit -= 9;
                }
                sum += digit;
            }
            digits[15] = (10 - sum % 10) % 10;
            return string.Concat(digits);
        }

        // ===== 1. CARD BANAO =====
        // POST: api/BankCard/create
        [HttpPost("create")]
        public async Task<IActionResult> CreateCard([FromBody] CreateCardRequest req)
        {
            var requestedType = req.CardType?.Trim();
            if (string.Equals(requestedType, "debit", StringComparison.OrdinalIgnoreCase)) requestedType = "Debit";
            else if (string.Equals(requestedType, "credit", StringComparison.OrdinalIgnoreCase)) requestedType = "Credit";
            else return BadRequest(new { message = "Card type must be Debit or Credit" });

            var userId = GetUserId();
            var account = await _context.BankAccounts.Include(a => a.User).FirstOrDefaultAsync(a => a.UserId == userId);
            if (account == null) return NotFound(new { message = "Bank account not found. Pehle account banao." });
            if (!account.IsActive) return BadRequest(new { message = "Cards cannot be issued for an inactive account" });
            if (string.IsNullOrWhiteSpace(account.User?.Name)) return BadRequest(new { message = "Account holder name is missing" });

            var alreadyHasType = await _context.BankCards.AnyAsync(c =>
                c.BankAccountId == account.Id && c.CardType == requestedType && c.IsActive);
            if (alreadyHasType)
                return Conflict(new { message = $"You already have an active {requestedType} card for this account. Close it before requesting a replacement." });

            var cardNumber = GenerateCardNumber();
            var expiry = DateTime.UtcNow.AddYears(5).ToString("MM/yy");

            var card = new BankCard
            {
                Id = Guid.NewGuid(),
                BankAccountId = account.Id,
                CardNumberEncrypted = _encryption.Encrypt(cardNumber),
                Last4Digits = cardNumber.Substring(cardNumber.Length - 4),
                CardHolderName = account.User.Name,
                Expiry = expiry,
                CardType = requestedType,
                IsFrozen = false,
                IsActive = true,
                CreatedAt = DateTime.UtcNow
            };

            _context.BankCards.Add(card);
            try
            {
                await _context.SaveChangesAsync();
            }
            catch (DbUpdateException)
            {
                // The filtered unique index is the final guard against two
                // concurrent create requests racing past the check above.
                var concurrentCardExists = await _context.BankCards.AnyAsync(c =>
                    c.BankAccountId == account.Id && c.CardType == requestedType && c.IsActive);
                if (concurrentCardExists)
                    return Conflict(new { message = $"You already have an active {requestedType} card for this account." });
                throw;
            }

            return Ok(new
            {
                message = "Card created successfully",
                cardId = card.Id,
                last4Digits = card.Last4Digits,
                cardHolderName = card.CardHolderName,
                expiry = card.Expiry,
                cardType = card.CardType,
                isFrozen = card.IsFrozen
            });
        }

        // Permanently close a card for new use while retaining it for audit/history.
        [HttpDelete("{cardId:guid}")]
        public async Task<IActionResult> CloseCard(Guid cardId)
        {
            var userId = GetUserId();
            var card = await _context.BankCards
                .Include(c => c.BankAccount)
                .FirstOrDefaultAsync(c => c.Id == cardId && c.BankAccount!.UserId == userId && c.IsActive);
            if (card == null) return NotFound(new { message = "Active card not found" });

            card.IsActive = false;
            card.IsFrozen = true;
            card.ClosedAt = DateTime.UtcNow;
            await _context.SaveChangesAsync();
            return Ok(new { message = "Card closed. Its transaction history has been retained.", closedAt = card.ClosedAt });
        }

        // ===== 2. MERE CARDS DEKHO =====
        // GET: api/BankCard/my-cards
        [HttpGet("my-cards")]
        public async Task<IActionResult> GetMyCards()
        {
            var userId = GetUserId();
            var account = await _context.BankAccounts.FirstOrDefaultAsync(a => a.UserId == userId);
            if (account == null) return NotFound(new { message = "Account not found" });

            var cards = await _context.BankCards
                .Where(c => c.BankAccountId == account.Id && c.IsActive)
                .Select(c => new
                {
                    c.Id,
                    c.Last4Digits,
                    cardHolderName = c.BankAccount!.User!.Name,
                    c.Expiry,
                    c.CardType,
                    c.IsFrozen,
                    c.CreatedAt
                })
                .ToListAsync();

            return Ok(cards);
        }

        [HttpGet("details/{cardId:guid}")]
        public async Task<IActionResult> GetCardDetails(Guid cardId)
        {
            var userId = GetUserId();
            var card = await _context.BankCards
                .Include(c => c.BankAccount)
                .ThenInclude(a => a!.User)
                .FirstOrDefaultAsync(c => c.Id == cardId && c.BankAccount!.UserId == userId && c.IsActive);
            if (card?.BankAccount == null || card.BankAccount.User == null)
                return NotFound(new { message = "Card not found" });

            Response.Headers.CacheControl = "no-store";

            // Full PAN is never exposed via API by design.
            return Ok(new
            {
                cardId = card.Id,
                maskedCardNumber = $"**** **** **** {card.Last4Digits}",
                cardHolderName = card.BankAccount.User.Name,
                expiry = card.Expiry,
                status = card.IsFrozen ? "Frozen" : card.IsActive ? "Active" : "Inactive",
                cardType = card.CardType,
                linkedAccountNumber = card.BankAccount.AccountNumber,
                cvvStored = false,
                cvvMessage = "CVV is not stored and cannot be retrieved for your protection."
            });
        }

        // ===== 3. CARD FREEZE KARO - Chori ho jaye to =====
        // POST: api/BankCard/freeze/{cardId}
        [HttpPost("freeze/{cardId}")]
        public async Task<IActionResult> FreezeCard(Guid cardId)
        {
            var userId = GetUserId();
            var card = await _context.BankCards
                .Include(c => c.BankAccount)
                .FirstOrDefaultAsync(c => c.Id == cardId && c.BankAccount!.UserId == userId && c.IsActive);

            if (card == null) return NotFound(new { message = "Card not found" });

            card.IsFrozen = true;
            await _context.SaveChangesAsync();
            return Ok(new { message = "Card frozen successfully. Ab is se payment nahi hoga." });
        }

        // ===== 4. CARD UNFREEZE KARO =====
        // POST: api/BankCard/unfreeze/{cardId}
        [HttpPost("unfreeze/{cardId}")]
        public async Task<IActionResult> UnfreezeCard(Guid cardId)
        {
            var userId = GetUserId();
            var card = await _context.BankCards
                .Include(c => c.BankAccount)
                .FirstOrDefaultAsync(c => c.Id == cardId && c.BankAccount!.UserId == userId && c.IsActive);

            if (card == null) return NotFound(new { message = "Card not found" });

            card.IsFrozen = false;
            await _context.SaveChangesAsync();
            return Ok(new { message = "Card unfreezed successfully." });
        }

        // ===== 5. CARD SE PAYMENT =====
        // POST: api/BankCard/pay
        [HttpPost("pay")]
        public async Task<IActionResult> PayWithCard([FromBody] PayWithCardRequest req, [FromServices] SpendingAlertService alertService, [FromServices] ILogger<BankCardController> logger)
        {
            if (req.Amount <= 0) return BadRequest(new { message = "Amount must be greater than 0" });
            if (string.IsNullOrWhiteSpace(req.IdempotencyKey)) return BadRequest(new { message = "IdempotencyKey is required" });
            if ((!string.IsNullOrWhiteSpace(req.Category) && !CategorizationService.IsValid(req.Category)) || (req.MerchantName?.Trim().Length ?? 0) > 100)
                return BadRequest(new { message = "Category or merchant name is invalid" });

            var userId = GetUserId();
            var card = await _context.BankCards
                .Include(c => c.BankAccount)
                .FirstOrDefaultAsync(c => c.Id == req.CardId && c.BankAccount!.UserId == userId);

            if (card == null) return NotFound(new { message = "Card not found" });
            if (!card.IsActive) return BadRequest(new { message = "Card is not active" });
            if (card.IsFrozen) return BadRequest(new { message = "Card is frozen. Pehle unfreeze karo." });

            var account = card.BankAccount!;
            var existing = await _context.BankTransactions.FirstOrDefaultAsync(t => t.IdempotencyKey == req.IdempotencyKey);
            if (existing != null)
            {
                if (existing.Type != "CardPayment" || existing.FromAccountId != account.Id)
                    return Conflict(new { message = "Idempotency key has already been used" });
                return Ok(new { message = "Duplicate payment - already processed", transactionId = existing.Id });
            }
            if (account.Balance < req.Amount) return BadRequest(new { message = "Insufficient balance" });

            using var transaction = await _context.Database.BeginTransactionAsync();
            try
            {
                var debited = await _context.BankAccounts
                    .Where(a => a.Id == account.Id && a.Balance >= req.Amount
                        && a.Cards.Any(c => c.Id == card.Id && c.IsActive && !c.IsFrozen))
                    .ExecuteUpdateAsync(update => update.SetProperty(a => a.Balance, a => a.Balance - req.Amount));
                if (debited == 0)
                {
                    await transaction.RollbackAsync();
                    var remainsUsable = await _context.BankCards.AnyAsync(c =>
                        c.Id == card.Id && c.IsActive && !c.IsFrozen && c.BankAccountId == account.Id);
                    if (!remainsUsable) return BadRequest(new { message = "Card is no longer active" });
                    return BadRequest(new { message = "Insufficient balance" });
                }
                await _context.Entry(account).ReloadAsync();

                var bankTx = new BankTransaction
                {
                    Id = Guid.NewGuid(),
                    FromAccountId = account.Id,
                    ToAccountId = null,
                    Amount = req.Amount,
                    Type = "CardPayment",
                    Status = "Success",
                    Description = req.Description ?? $"Card payment - ****{card.Last4Digits}",
                    Category = string.IsNullOrWhiteSpace(req.Category)
                        ? new CategorizationService().AutoCategorize(req.Description, req.MerchantName, req.Amount).ToString()
                        : Enum.Parse<TransactionCategory>(req.Category.Trim(), true).ToString(),
                    MerchantName = string.IsNullOrWhiteSpace(req.MerchantName) ? null : req.MerchantName.Trim(),
                    IdempotencyKey = req.IdempotencyKey,
                    CreatedAt = DateTime.UtcNow
                };

                _context.BankTransactions.Add(bankTx);
                await _context.SaveChangesAsync();
                await TryCreateAlertsInsideTransaction(userId, bankTx, alertService, logger, transaction);
                await transaction.CommitAsync();

                return Ok(new { message = "Card payment successful", newBalance = account.Balance, transactionId = bankTx.Id, last4 = card.Last4Digits });
            }
            catch
            {
                await transaction.RollbackAsync();
                throw;
            }
        }

        private async Task TryCreateAlertsInsideTransaction(
            Guid userId,
            BankTransaction tx,
            SpendingAlertService service,
            ILogger logger,
            Microsoft.EntityFrameworkCore.Storage.IDbContextTransaction transaction)
        {
            const string savepoint = "BeforeSpendingAlerts";
            var savepointCreated = false;
            try
            {
                await transaction.CreateSavepointAsync(savepoint);
                savepointCreated = true;
                var alerts = await service.AnalyzeTransaction(userId, tx);
                if (alerts.Count == 0) return;
                _context.FraudAlerts.AddRange(alerts);
                await _context.SaveChangesAsync();
            }
            catch (Exception ex)
            {
                if (savepointCreated)
                {
                    try { await transaction.RollbackToSavepointAsync(savepoint); }
                    catch (Exception rollbackException)
                    {
                        logger.LogError(rollbackException, "Spending alert savepoint rollback failed for transaction {TransactionId}", tx.Id);
                    }
                }

                foreach (var entry in _context.ChangeTracker.Entries<FraudAlert>().Where(entry => entry.State == EntityState.Added).ToList())
                    entry.State = EntityState.Detached;
                logger.LogError(ex, "Spending alert analysis failed for transaction {TransactionId}", tx.Id);
            }
        }
    }
}
