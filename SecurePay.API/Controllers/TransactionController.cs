using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using System.Security.Cryptography;
using System.Security.Claims;
using SecurePay.Domain.Entities;
using SecurePay.Infrastructure.Data;
using SecurePay.API.DTOs;
using SecurePay.Infrastructure.Services;

namespace SecurePay.API.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    [Authorize]
    public class TransactionController : ControllerBase
    {
        private readonly AppDbContext _context;
        private readonly EncryptionService _encryptionService;

        public TransactionController(AppDbContext context, EncryptionService encryptionService)
        {
            _context = context;
            _encryptionService = encryptionService;
        }

        private Guid GetUserId() => Guid.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);

        [HttpGet("by-category")]
        public async Task<IActionResult> ByCategory(int year, int month)
        {
            if (month is < 1 or > 12) return BadRequest(new { message = "Month must be 1 through 12" });
            var userId = GetUserId(); var start = new DateTime(year, month, 1); var end = start.AddMonths(1);
            var rows = await _context.BankTransactions.AsNoTracking().Where(t => t.FromAccount!.UserId == userId && (t.Status == "Completed" || t.Status == "Success") && t.CreatedAt >= start && t.CreatedAt < end)
                .GroupBy(t => t.Category ?? "Other").Select(g => new { Category = g.Key, TotalSpent = g.Sum(t => t.Amount), Count = g.Count() }).ToListAsync();
            return Ok(rows);
        }

        [HttpPatch("{id:guid}/category")]
        public async Task<IActionResult> UpdateCategory(Guid id, [FromBody] CategoryUpdateDto req)
        {
            if (!CategorizationService.IsValid(req.Category) || req.MerchantName?.Length > 100) return BadRequest(new { message = "Category or merchant name is invalid" });
            var userId = GetUserId();
            var tx = await _context.BankTransactions.FirstOrDefaultAsync(t => t.Id == id && (t.FromAccount!.UserId == userId || t.ToAccount!.UserId == userId));
            if (tx == null) return NotFound();
            tx.Category = Enum.Parse<TransactionCategory>(req.Category!, true).ToString(); tx.MerchantName = req.MerchantName?.Trim();
            await _context.SaveChangesAsync(); return Ok(new { tx.Id, tx.Category, tx.MerchantName });
        }

        [HttpGet("search")]
        public async Task<IActionResult> Search(string? query, string? category, string? status, decimal? minAmount, decimal? maxAmount, DateTime? from, DateTime? to, int page = 1, int pageSize = 20)
        {
            page = Math.Max(1, page); pageSize = Math.Clamp(pageSize, 1, 50); var userId = GetUserId();
            var q = _context.BankTransactions.AsNoTracking().Where(t => t.FromAccount!.UserId == userId || t.ToAccount!.UserId == userId);
            if (!string.IsNullOrWhiteSpace(query)) q = q.Where(t => (t.MerchantName ?? "").Contains(query) || t.Description.Contains(query) || (t.Category ?? "").Contains(query));
            if (!string.IsNullOrWhiteSpace(category)) q = q.Where(t => t.Category == category);
            if (!string.IsNullOrWhiteSpace(status))
            {
                if (status.Equals("Pending", StringComparison.OrdinalIgnoreCase)) q = q.Where(t => t.Status.StartsWith("Pending"));
                else if (status.Equals("Completed", StringComparison.OrdinalIgnoreCase)) q = q.Where(t => t.Status == "Completed" || t.Status == "Success");
                else q = q.Where(t => t.Status == status);
            }
            if (minAmount.HasValue) q = q.Where(t => t.Amount >= minAmount);
            if (maxAmount.HasValue) q = q.Where(t => t.Amount <= maxAmount);
            if (from.HasValue) q = q.Where(t => t.CreatedAt >= from.Value);
            if (to.HasValue) q = q.Where(t => t.CreatedAt < to.Value.AddDays(1));
            var count = await q.CountAsync(); var items = await q.OrderByDescending(t => t.CreatedAt).Skip((page - 1) * pageSize).Take(pageSize)
                .Select(t => new { t.Id, t.Type, t.Status, t.Amount, t.Description, t.Category, t.MerchantName, t.CreatedAt }).ToListAsync();
            return Ok(new { Items = items, TotalCount = count, Page = page, PageSize = pageSize });
        }

        [HttpGet("alerts")]
        public async Task<IActionResult> Alerts() => Ok(await _context.FraudAlerts.AsNoTracking().Where(a => a.UserId == GetUserId()).OrderByDescending(a => a.CreatedAt).ToListAsync());

        [HttpGet("alerts/unread-count")]
        public async Task<IActionResult> UnreadAlertCount() => Ok(new { Count = await _context.FraudAlerts.CountAsync(a => a.UserId == GetUserId() && !a.IsRead) });

        [HttpPost("alerts/{id:guid}/read")]
        public async Task<IActionResult> MarkAlertRead(Guid id)
        {
            var alert = await _context.FraudAlerts.FirstOrDefaultAsync(a => a.Id == id && a.UserId == GetUserId());
            if (alert == null) return NotFound(); alert.IsRead = true; await _context.SaveChangesAsync(); return Ok(new { alert.Id, alert.IsRead });
        }

        // Money requests are recorded as pending. Only an authenticated admin approval settles them.
        [HttpPost("funding-request")]
        public async Task<IActionResult> RequestFunding([FromBody] FundingRequestDto req)
        {
            if (!ValidCategory(req.Category) || (req.MerchantName?.Length ?? 0) > 100) return BadRequest(new { message = "Category or merchant name is invalid" });
            if (req.Amount <= 0) return BadRequest(new { message = "Amount must be greater than 0" });
            if (req.Amount > 50000) return BadRequest(new { message = "Funding requests are limited to PKR 50,000" });
            if (string.IsNullOrWhiteSpace(req.IdempotencyKey)) return BadRequest(new { message = "IdempotencyKey is required" });

            var sourceType = req.SourceType?.Trim();
            var isOtherBank = string.Equals(sourceType, "OtherBank", StringComparison.OrdinalIgnoreCase);
            var isBranchCash = string.Equals(sourceType, "BranchCash", StringComparison.OrdinalIgnoreCase);
            if (!isOtherBank && !isBranchCash) return BadRequest(new { message = "Choose a supported funding method" });
            if (isOtherBank && (string.IsNullOrWhiteSpace(req.SourceBankName) || string.IsNullOrWhiteSpace(req.SourceAccountNumber) || string.IsNullOrWhiteSpace(req.ReferenceId)))
                return BadRequest(new { message = "Source bank, source account number, and transfer reference are required" });
            if (isBranchCash && string.IsNullOrWhiteSpace(req.BranchName))
                return BadRequest(new { message = "Branch name or code is required" });
            if ((req.SourceBankName?.Length ?? 0) > 60 || (req.SourceAccountNumber?.Length ?? 0) > 34 || (req.ReferenceId?.Length ?? 0) > 50 || (req.BranchName?.Length ?? 0) > 100)
                return BadRequest(new { message = "Funding details are too long" });

            var userId = GetUserId();
            var account = await _context.BankAccounts.FirstOrDefaultAsync(a => a.UserId == userId);
            if (account == null) return NotFound(new { message = "Account not found" });

            var existing = await _context.BankTransactions.FirstOrDefaultAsync(t => t.IdempotencyKey == req.IdempotencyKey);
            if (existing != null)
            {
                if (existing.Type != "Deposit" || existing.ToAccountId != account.Id)
                    return Conflict(new { message = "Idempotency key has already been used" });
                return Ok(new
                {
                    transactionId = existing.Id,
                    status = existing.Status,
                    securePayReference = FundingReference(existing.Id),
                    referenceId = existing.ExternalReferenceId,
                    balanceChanged = false
                });
            }

            var tx = new BankTransaction
            {
                Id = Guid.NewGuid(),
                ToAccountId = account.Id,
                Amount = req.Amount,
                Type = "Deposit",
                Status = isOtherBank ? "PendingBank" : "PendingBranch",
                IdempotencyKey = req.IdempotencyKey.Trim(),
                Description = isOtherBank
                    ? $"Funding request from {req.SourceBankName!.Trim()} via Raast/IBFT"
                    : $"Cash deposit request at {req.BranchName!.Trim()}",
                Category = req.Category ?? new CategorizationService().AutoCategorize(isOtherBank ? $"Funding from {req.SourceBankName}" : "Cash deposit", req.MerchantName, req.Amount).ToString(),
                MerchantName = req.MerchantName?.Trim(),
                FundingMethod = isOtherBank ? "Raast/IBFT" : "Branch Cash",
                SourceBankName = isOtherBank ? req.SourceBankName!.Trim() : null,
                SourceAccountLast4 = isOtherBank ? LastFour(req.SourceAccountNumber!) : null,
                ExternalReferenceId = isOtherBank ? req.ReferenceId!.Trim() : null,
                BranchName = isBranchCash ? req.BranchName!.Trim() : null,
                CreatedAt = DateTime.UtcNow
            };

            _context.BankTransactions.Add(tx);
            await _context.SaveChangesAsync();
            return Ok(new
            {
                transactionId = tx.Id,
                status = tx.Status,
                securePayReference = FundingReference(tx.Id),
                referenceId = tx.ExternalReferenceId,
                balanceChanged = false
            });
        }

        [HttpPost("cash-withdrawal-request")]
        public async Task<IActionResult> RequestCashWithdrawal([FromBody] CashWithdrawalRequestDto req)
        {
            if (!ValidCategory(req.Category) || (req.MerchantName?.Length ?? 0) > 100) return BadRequest(new { message = "Category or merchant name is invalid" });
            if (req.Amount <= 0) return BadRequest(new { message = "Amount must be greater than 0" });
            if (req.Amount > 50000) return BadRequest(new { message = "Withdrawal requests are limited to PKR 50,000" });
            if (string.IsNullOrWhiteSpace(req.IdempotencyKey)) return BadRequest(new { message = "IdempotencyKey is required" });

            var isAtm = string.Equals(req.DestinationType?.Trim(), "ATM", StringComparison.OrdinalIgnoreCase);
            var isOtherBank = string.Equals(req.DestinationType?.Trim(), "OtherBank", StringComparison.OrdinalIgnoreCase);
            if (!isAtm && !isOtherBank) return BadRequest(new { message = "Destination must be ATM or Other Bank Account" });
            if (isOtherBank && string.IsNullOrWhiteSpace(req.DestinationAccountNumber))
                return BadRequest(new { message = "Destination account number is required" });
            if ((req.DestinationAccountNumber?.Length ?? 0) > 34 || (req.DestinationDetails?.Length ?? 0) > 80)
                return BadRequest(new { message = "Withdrawal details are too long" });

            var userId = GetUserId();
            var account = await _context.BankAccounts.FirstOrDefaultAsync(a => a.UserId == userId);
            if (account == null) return NotFound(new { message = "Account not found" });
            if (account.Balance < req.Amount) return BadRequest(new { message = "Insufficient Balance" });

            var existing = await _context.BankTransactions.FirstOrDefaultAsync(t => t.IdempotencyKey == req.IdempotencyKey);
            if (existing != null)
            {
                if (existing.Type != "Withdrawal" || existing.FromAccountId != account.Id)
                    return Conflict(new { message = "Idempotency key has already been used" });
                return Ok(new { transactionId = existing.Id, status = existing.Status, referenceId = $"WDR-{existing.Id.ToString("N")[..8].ToUpperInvariant()}", balanceChanged = false });
            }

            var tx = new BankTransaction
            {
                Id = Guid.NewGuid(),
                FromAccountId = account.Id,
                Amount = req.Amount,
                Type = "Withdrawal",
                Status = "Pending",
                IdempotencyKey = req.IdempotencyKey.Trim(),
                Description = isAtm
                    ? "Cash withdrawal request to ATM"
                    : "Transfer-out request to another bank",
                Category = req.Category ?? new CategorizationService().AutoCategorize(isAtm ? "ATM withdrawal" : "Bank transfer", req.MerchantName, req.Amount).ToString(),
                MerchantName = req.MerchantName?.Trim(),
                WithdrawalDestinationType = isAtm ? "ATM" : "Other Bank Account",
                WithdrawalDestinationLast4 = isOtherBank ? LastFour(req.DestinationAccountNumber!) : null,
                CreatedAt = DateTime.UtcNow
            };
            _context.BankTransactions.Add(tx);
            await _context.SaveChangesAsync();
            return Ok(new { transactionId = tx.Id, status = tx.Status, referenceId = $"WDR-{tx.Id.ToString("N")[..8].ToUpperInvariant()}", balanceChanged = false });
        }

        [HttpPost("bill-payment")]
        public async Task<IActionResult> BillPayment([FromBody] BillPaymentRequestDto req, [FromServices] SpendingAlertService alertService, [FromServices] ILogger<TransactionController> logger)
        {
            if (!ValidCategory(req.Category) || (req.MerchantName?.Length ?? 0) > 100) return BadRequest(new { message = "Category or merchant name is invalid" });
            if (req.Amount <= 0) return BadRequest(new { message = "Amount must be greater than 0" });
            if (string.IsNullOrWhiteSpace(req.IdempotencyKey)) return BadRequest(new { message = "IdempotencyKey is required" });
            if (string.IsNullOrWhiteSpace(req.Description)) return BadRequest(new { message = "Payment description is required" });

            var account = await _context.BankAccounts.FirstOrDefaultAsync(a => a.UserId == GetUserId());
            if (account == null) return NotFound(new { message = "Account not found" });
            var existing = await _context.BankTransactions.FirstOrDefaultAsync(t => t.IdempotencyKey == req.IdempotencyKey);
            if (existing != null)
            {
                if (existing.Type != "BillPayment" || existing.FromAccountId != account.Id)
                    return Conflict(new { message = "Idempotency key has already been used" });
                return Ok(new { transactionId = existing.Id, status = existing.Status });
            }

            using var transaction = await _context.Database.BeginTransactionAsync();
            var debited = await _context.BankAccounts.Where(a => a.Id == account.Id && a.Balance >= req.Amount)
                .ExecuteUpdateAsync(update => update.SetProperty(a => a.Balance, a => a.Balance - req.Amount));
            if (debited == 0)
            {
                await transaction.RollbackAsync();
                return BadRequest(new { message = "Insufficient Balance" });
            }
            var tx = new BankTransaction
            {
                Id = Guid.NewGuid(), FromAccountId = account.Id, Amount = req.Amount,
                Type = "BillPayment", Status = "Success", Description = req.Description.Trim(),
                Category = req.Category ?? new CategorizationService().AutoCategorize(req.Description, req.MerchantName, req.Amount).ToString(), MerchantName = req.MerchantName?.Trim(),
                IdempotencyKey = req.IdempotencyKey!.Trim(), CreatedAt = DateTime.UtcNow
            };
            _context.BankTransactions.Add(tx);
            await _context.SaveChangesAsync();
            await transaction.CommitAsync();
            await TryCreateAlerts(GetUserId(), tx, alertService, logger);
            return Ok(new { transactionId = tx.Id, status = tx.Status });
        }

        [HttpGet("pending-requests")]
        [Authorize(Roles = "TopAdmin")]
        public async Task<IActionResult> GetPendingRequests()
        {
            var requests = await _context.BankTransactions
                .Where(t => (t.Type == "Deposit" && (t.Status == "PendingBank" || t.Status == "PendingBranch"))
                    || (t.Type == "Withdrawal" && t.Status == "Pending"))
                .OrderBy(t => t.CreatedAt)
                .Select(t => new
                {
                    transactionId = t.Id,
                    t.Type,
                    t.Status,
                    t.Amount,
                    t.Description,
                    t.FundingMethod,
                    t.SourceBankName,
                    t.SourceAccountLast4,
                    t.ExternalReferenceId,
                    t.BranchName,
                    t.WithdrawalDestinationType,
                    t.WithdrawalDestinationLast4,
                    t.CreatedAt,
                    accountNumber = t.Type == "Deposit" ? t.ToAccount!.AccountNumber : t.FromAccount!.AccountNumber,
                    accountType = t.Type == "Deposit" ? t.ToAccount!.AccountType : t.FromAccount!.AccountType,
                    kycStatus = t.Type == "Deposit" ? t.ToAccount!.KycStatus : t.FromAccount!.KycStatus,
                    customerName = t.Type == "Deposit" ? t.ToAccount!.User!.Name : t.FromAccount!.User!.Name,
                    customerEmail = t.Type == "Deposit" ? t.ToAccount!.User!.Email : t.FromAccount!.User!.Email,
                    customerPhone = t.Type == "Deposit" ? t.ToAccount!.User!.Phone : t.FromAccount!.User!.Phone,
                    customerCnicEncrypted = t.Type == "Deposit" ? t.ToAccount!.User!.CnicEncrypted : t.FromAccount!.User!.CnicEncrypted,
                    t.BankConfirmationAt,
                    bankConfirmedBy = t.BankConfirmedByUser == null ? null : t.BankConfirmedByUser.Name,
                    t.BranchApprovalAt,
                    branchApprovedBy = t.BranchApprovedByUser == null ? null : t.BranchApprovedByUser.Name
                })
                .ToListAsync();
            var response = requests.Select(t => new
            {
                t.transactionId,
                t.Type,
                t.Status,
                t.Amount,
                t.Description,
                securePayReference = $"{(t.Type == "Deposit" ? "SDP" : "WDR")}-{t.transactionId.ToString("N")[..8].ToUpperInvariant()}",
                t.FundingMethod,
                t.SourceBankName,
                t.SourceAccountLast4,
                t.ExternalReferenceId,
                t.BranchName,
                t.WithdrawalDestinationType,
                t.WithdrawalDestinationLast4,
                t.CreatedAt,
                t.accountNumber,
                t.accountType,
                t.kycStatus,
                customer = new
                {
                    fullName = t.customerName,
                    email = t.customerEmail,
                    phone = t.customerPhone,
                    cnic = MaskCnic(t.customerCnicEncrypted)
                },
                t.BankConfirmationAt,
                t.bankConfirmedBy,
                t.BranchApprovalAt,
                t.branchApprovedBy
            });
            return Ok(response);
        }

        [HttpPost("simulate-bank-confirmation/{transactionId:guid}")]
        [Authorize(Roles = "TopAdmin")]
        public async Task<IActionResult> SimulateBankConfirmation(Guid transactionId)
        {
            var bankConfirmationAt = DateTime.UtcNow;
            var userId = GetUserId();
            var changed = await _context.BankTransactions
                .Where(t => t.Id == transactionId && t.Type == "Deposit" && t.Status == "PendingBank"
                    && t.FundingMethod == "Raast/IBFT")
                .ExecuteUpdateAsync(update => update
                    .SetProperty(t => t.Status, "PendingBranch")
                    .SetProperty(t => t.BankConfirmationAt, bankConfirmationAt)
                    .SetProperty(t => t.BankConfirmedByUserId, userId));

            if (changed == 0)
            {
                var exists = await _context.BankTransactions.AnyAsync(t => t.Id == transactionId);
                return exists
                    ? Conflict(new { message = "Only a pending Raast/IBFT request can move to branch review" })
                    : NotFound(new { message = "Request not found" });
            }

            return Ok(new
            {
                transactionId,
                status = "PendingBranch",
                bankConfirmationAt,
                balanceChanged = false,
                message = "Simulated bank settlement recorded. Branch verification is still required."
            });
        }

        [HttpPost("approve-branch/{transactionId:guid}")]
        [Authorize(Roles = "TopAdmin")]
        public async Task<IActionResult> ApproveBranch(Guid transactionId, [FromServices] SpendingAlertService alertService, [FromServices] ILogger<TransactionController> logger)
        {
            using var transaction = await _context.Database.BeginTransactionAsync();
            var tx = await _context.BankTransactions.AsNoTracking().FirstOrDefaultAsync(t => t.Id == transactionId);
            if (tx == null) return NotFound(new { message = "Request not found" });
            if (tx.Type != "Deposit" || tx.Status != "PendingBranch")
                return Conflict(new { message = "Request is not waiting for branch verification" });

            var accountId = tx.ToAccountId;
            if (accountId == null) return BadRequest(new { message = "Request is missing its account" });
            var account = await _context.BankAccounts.FirstOrDefaultAsync(a => a.Id == accountId.Value);
            if (account == null) return NotFound(new { message = "Account not found" });

            var decisionAt = DateTime.UtcNow;
            var userId = GetUserId();
            var claimed = await _context.BankTransactions
                .Where(t => t.Id == tx.Id && t.Type == "Deposit" && t.Status == "PendingBranch")
                .ExecuteUpdateAsync(update => update
                    .SetProperty(t => t.Status, "Completed")
                    .SetProperty(t => t.BranchApprovalAt, decisionAt)
                    .SetProperty(t => t.BranchApprovedByUserId, userId)
                    .SetProperty(t => t.DecisionAt, decisionAt)
                    .SetProperty(t => t.DecisionByUserId, userId));
            if (claimed == 0)
            {
                await transaction.RollbackAsync();
                return Conflict(new { message = "Request is no longer waiting for branch verification" });
            }

            await _context.BankAccounts.Where(a => a.Id == account.Id)
                .ExecuteUpdateAsync(update => update.SetProperty(a => a.Balance, a => a.Balance + tx.Amount));
            var newBalance = await _context.BankAccounts.Where(a => a.Id == account.Id).Select(a => a.Balance).SingleAsync();
            await _context.BankTransactions.Where(t => t.Id == tx.Id)
                .ExecuteUpdateAsync(update => update.SetProperty(t => t.BalanceAfterSettlement, newBalance));
            await transaction.CommitAsync();
            tx.CreatedAt = decisionAt;
            await TryCreateAlerts(account.UserId, tx, alertService, logger);

            return Ok(new
            {
                transactionId = tx.Id,
                status = "Completed",
                type = tx.Type,
                amount = tx.Amount,
                fundingMethod = tx.FundingMethod,
                sourceBankName = tx.SourceBankName,
                sourceAccountLast4 = tx.SourceAccountLast4,
                externalReferenceId = tx.ExternalReferenceId,
                branchName = tx.BranchName,
                securePayReference = FundingReference(tx.Id),
                bankConfirmationAt = tx.BankConfirmationAt,
                branchApprovalAt = decisionAt,
                date = decisionAt,
                newBalance
            });
        }

        [HttpPost("approve-pending/{transactionId:guid}")]
        [Authorize(Roles = "TopAdmin")]
        public async Task<IActionResult> ApprovePending(Guid transactionId, [FromServices] SpendingAlertService alertService, [FromServices] ILogger<TransactionController> logger)
        {
            using var transaction = await _context.Database.BeginTransactionAsync();
            var tx = await _context.BankTransactions.AsNoTracking().FirstOrDefaultAsync(t => t.Id == transactionId);
            if (tx == null) return NotFound(new { message = "Request not found" });
            if (tx.Type != "Withdrawal" || tx.Status != "Pending")
                return Conflict(new { message = "Deposits require bank confirmation followed by branch approval" });

            var accountId = tx.FromAccountId;
            if (accountId == null) return BadRequest(new { message = "Request is missing its account" });
            var account = await _context.BankAccounts.FirstOrDefaultAsync(a => a.Id == accountId.Value);
            if (account == null) return NotFound(new { message = "Account not found" });

            var decisionAt = DateTime.UtcNow;
            var userId = GetUserId();
            var claimed = await _context.BankTransactions
                .Where(t => t.Id == tx.Id && t.Status == "Pending")
                .ExecuteUpdateAsync(update => update
                    .SetProperty(t => t.Status, "Completed")
                    .SetProperty(t => t.DecisionAt, decisionAt)
                    .SetProperty(t => t.DecisionByUserId, userId));
            if (claimed == 0)
            {
                await transaction.RollbackAsync();
                return Conflict(new { message = "Request is no longer pending" });
            }

            var debited = await _context.BankAccounts.Where(a => a.Id == account.Id && a.Balance >= tx.Amount)
                .ExecuteUpdateAsync(update => update.SetProperty(a => a.Balance, a => a.Balance - tx.Amount));
            if (debited == 0)
            {
                await transaction.RollbackAsync();
                return BadRequest(new { message = "Insufficient Balance at approval time" });
            }

            var newBalance = await _context.BankAccounts.Where(a => a.Id == account.Id).Select(a => a.Balance).SingleAsync();
            await _context.BankTransactions.Where(t => t.Id == tx.Id)
                .ExecuteUpdateAsync(update => update.SetProperty(t => t.BalanceAfterSettlement, newBalance));
            await transaction.CommitAsync();
            tx.CreatedAt = decisionAt;
            await TryCreateAlerts(account.UserId, tx, alertService, logger);
            return Ok(new
            {
                transactionId = tx.Id,
                status = "Completed",
                type = tx.Type,
                amount = tx.Amount,
                fundingMethod = tx.FundingMethod,
                sourceBankName = tx.SourceBankName,
                sourceAccountLast4 = tx.SourceAccountLast4,
                externalReferenceId = tx.ExternalReferenceId,
                branchName = tx.BranchName,
                withdrawalDestinationType = tx.WithdrawalDestinationType,
                withdrawalDestinationLast4 = tx.WithdrawalDestinationLast4,
                securePayReference = tx.Type == "Deposit" ? FundingReference(tx.Id) : WithdrawalReference(tx.Id),
                date = decisionAt,
                newBalance
            });
        }

        [HttpPost("reject-pending/{transactionId:guid}")]
        [Authorize(Roles = "TopAdmin")]
        public async Task<IActionResult> RejectPending(Guid transactionId, [FromBody] AdminSettlementDecisionDto decision)
        {
            var reason = decision.Reason?.Trim();
            if (string.IsNullOrWhiteSpace(reason))
                return BadRequest(new { message = "A rejection reason is required" });
            if (reason.Length > 200)
                return BadRequest(new { message = "Rejection reason must be 200 characters or fewer" });

            var decisionAt = DateTime.UtcNow;
            var userId = GetUserId();
            var changed = await _context.BankTransactions
                .Where(t => t.Id == transactionId
                    && (t.Status == "Pending" || t.Status == "PendingBank" || t.Status == "PendingBranch")
                    && (t.Type == "Deposit" || t.Type == "Withdrawal"))
                .ExecuteUpdateAsync(update => update
                    .SetProperty(t => t.Status, "Rejected")
                    .SetProperty(t => t.DecisionAt, decisionAt)
                    .SetProperty(t => t.DecisionByUserId, userId)
                    .SetProperty(t => t.DecisionReason, reason));
            if (changed == 0)
            {
                var exists = await _context.BankTransactions.AnyAsync(t => t.Id == transactionId);
                return exists
                    ? Conflict(new { message = "Request is no longer pending" })
                    : NotFound(new { message = "Request not found" });
            }

            return Ok(new { transactionId, status = "Rejected", reason, balanceChanged = false });
        }

        [HttpPost("transfer")]
        public async Task<IActionResult> Transfer([FromBody] TransferRequestDto req, [FromServices] SpendingAlertService alertService, [FromServices] ILogger<TransactionController> logger)
        {
            if (!ValidCategory(req.Category) || (req.MerchantName?.Length ?? 0) > 100) return BadRequest(new { message = "Category or merchant name is invalid" });
            if (req.Amount <= 0) return BadRequest(new { message = "Amount must be greater than 0" });
            if (string.IsNullOrWhiteSpace(req.IdempotencyKey)) return BadRequest(new { message = "IdempotencyKey is required" });
            if (string.IsNullOrWhiteSpace(req.ToAccountNumber)) return BadRequest(new { message = "ToAccountNumber is required" });

            var userId = GetUserId();
            var fromAccount = await _context.BankAccounts.FirstOrDefaultAsync(a => a.UserId == userId);
            if (fromAccount == null) return NotFound(new { message = "Your account not found" });

            var existing = await _context.BankTransactions.FirstOrDefaultAsync(t => t.IdempotencyKey == req.IdempotencyKey);
            if (existing != null)
            {
                if (existing.Type != "Transfer" || existing.FromAccountId != fromAccount.Id)
                    return Conflict(new { message = "Idempotency key has already been used" });
                return Ok(new { message = "Duplicate request - already processed", transactionId = existing.Id });
            }

            var toAccount = await _context.BankAccounts.FirstOrDefaultAsync(a => a.AccountNumber == req.ToAccountNumber);
            if (toAccount == null) return NotFound(new { message = "Receiver account not found" });
            if (toAccount.Id == fromAccount.Id) return BadRequest(new { message = "Cannot transfer to own account" });
            if (fromAccount.Balance < req.Amount) return BadRequest(new { message = "Insufficient balance" });

            using var transaction = await _context.Database.BeginTransactionAsync();
            try
            {
                var debited = await _context.BankAccounts
                    .Where(a => a.Id == fromAccount.Id && a.Balance >= req.Amount)
                    .ExecuteUpdateAsync(update => update.SetProperty(a => a.Balance, a => a.Balance - req.Amount));
                if (debited == 0)
                {
                    await transaction.RollbackAsync();
                    return BadRequest(new { message = "Insufficient balance" });
                }
                var credited = await _context.BankAccounts
                    .Where(a => a.Id == toAccount.Id)
                    .ExecuteUpdateAsync(update => update.SetProperty(a => a.Balance, a => a.Balance + req.Amount));
                if (credited == 0)
                {
                    await transaction.RollbackAsync();
                    return NotFound(new { message = "Receiver account not found" });
                }
                await _context.Entry(fromAccount).ReloadAsync();

                var bankTx = new BankTransaction
                {
                    Id = Guid.NewGuid(), FromAccountId = fromAccount.Id, ToAccountId = toAccount.Id,
                    Amount = req.Amount, Type = "Transfer", Status = "Success",
                    Category = req.Category ?? new CategorizationService().AutoCategorize(req.Description, req.MerchantName, req.Amount).ToString(), MerchantName = req.MerchantName?.Trim(),
                    Description = req.Description ?? $"Transfer to {req.ToAccountNumber}",
                    IdempotencyKey = req.IdempotencyKey!.Trim(), CreatedAt = DateTime.UtcNow
                };

                _context.BankTransactions.Add(bankTx);
                await _context.SaveChangesAsync();
                await transaction.CommitAsync();
                await TryCreateAlerts(userId, bankTx, alertService, logger);
                return Ok(new { message = "Transfer successful", newBalance = fromAccount.Balance, transactionId = bankTx.Id, toAccount = toAccount.AccountNumber });
            }
            catch
            {
                await transaction.RollbackAsync();
                throw;
            }
        }

        private async Task TryCreateAlerts(Guid userId, BankTransaction tx, SpendingAlertService service, ILogger logger)
        {
            try
            {
                var alerts = await service.AnalyzeTransaction(userId, tx);
                if (alerts.Count == 0) return;
                _context.FraudAlerts.AddRange(alerts);
                await _context.SaveChangesAsync();
            }
            catch (Exception ex) { logger.LogError(ex, "Spending alert analysis failed for transaction {TransactionId}", tx.Id); }
        }

        private static string LastFour(string value)
        {
            var normalized = value.Trim();
            return normalized.Length <= 4 ? normalized : normalized[^4..];
        }

        private static bool ValidCategory(string? category) => category is null || CategorizationService.IsValid(category);

        private string? MaskCnic(string? encrypted)
        {
            if (string.IsNullOrWhiteSpace(encrypted)) return null;
            try
            {
                var cnic = _encryptionService.Decrypt(encrypted);
                var digits = new string(cnic.Where(char.IsDigit).ToArray());
                return digits.Length == 0 ? null : $"XXXXX-XXXXXXX-{digits[^1]}";
            }
            catch (CryptographicException)
            {
                return null;
            }
            catch (FormatException)
            {
                return null;
            }
        }

        private static string FundingReference(Guid id) => $"SDP-{id.ToString("N")[..8].ToUpperInvariant()}";
        private static string WithdrawalReference(Guid id) => $"WDR-{id.ToString("N")[..8].ToUpperInvariant()}";
    }

    public record CategoryUpdateDto(string? Category, string? MerchantName);
}
