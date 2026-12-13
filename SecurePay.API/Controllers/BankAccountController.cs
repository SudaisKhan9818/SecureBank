using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using System.Security.Claims;
using SecurePay.Infrastructure.Data;

namespace SecurePay.API.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    [Authorize] // Bina Token ke koi account nahi dekh sakta - Bank ka Darwaza
    public class BankAccountController : ControllerBase
    {
        private readonly AppDbContext _context;

        public BankAccountController(AppDbContext context)
        {
            _context = context;
        }

        private Guid GetUserId()
        {
            var id = User.FindFirstValue(ClaimTypes.NameIdentifier);
            return Guid.Parse(id!);
        }

        [HttpGet("statement-summary")]
        public async Task<IActionResult> GetStatementSummary(int year, int month, [FromServices] SecurePay.Infrastructure.Services.StatementService service)
        {
            if (month is < 1 or > 12) return BadRequest(new { message = "Month must be 1 through 12" });
            return Ok(await service.GetMonthlySummary(GetUserId(), year, month));
        }

        // ===== MERA ACCOUNT DEKHO =====
        // GET: api/BankAccount/my-account
        [HttpGet("my-account")]
        public async Task<IActionResult> GetMyAccount()
        {
            var userId = GetUserId();

            var account = await _context.BankAccounts
                .Include(a => a.User)
                .FirstOrDefaultAsync(a => a.UserId == userId);

            if (account == null)
                return NotFound(new { message = "Bank account not found" });

            return Ok(new
            {
                accountId = account.Id,
                accountNumber = account.AccountNumber,
                accountType = account.AccountType,
                balance = account.Balance,
                currency = account.Currency,
                kycStatus = account.KycStatus,
                isActive = account.IsActive,
                holderName = account.User!.Name,
                email = account.User.Email,
                createdAt = account.CreatedAt
            });
        }

        // ===== BALANCE CHECK =====
        // GET: api/BankAccount/balance
        [HttpGet("balance")]
        public async Task<IActionResult> GetBalance()
        {
            var userId = GetUserId();

            var account = await _context.BankAccounts
                .FirstOrDefaultAsync(a => a.UserId == userId);

            if (account == null)
                return NotFound(new { message = "Account not found" });

            return Ok(new
            {
                accountNumber = account.AccountNumber,
                balance = account.Balance,
                currency = account.Currency
            });
        }

        // ===== SAARI TRANSACTIONS DEKHO - Statement =====
        // GET: api/BankAccount/statement
        [HttpGet("statement")]
        public async Task<IActionResult> GetStatement()
        {
            var userId = GetUserId();

            var account = await _context.BankAccounts
                .FirstOrDefaultAsync(a => a.UserId == userId);

            if (account == null)
                return NotFound(new { message = "Account not found" });

            var transactions = await _context.BankTransactions
                .Where(t => t.FromAccountId == account.Id || t.ToAccountId == account.Id)
                .OrderByDescending(t => t.CreatedAt)
                .Select(t => new
                {
                    id = t.Id,
                    type = t.Type,
                    amount = t.Amount,
                    status = t.Status,
                    description = t.Description,
                    category = t.Category,
                    merchantName = t.MerchantName,
                    date = t.CreatedAt,
                    isIncoming = t.ToAccountId == account.Id,
                    fundingMethod = t.FundingMethod,
                    sourceBankName = t.SourceBankName,
                    sourceAccountLast4 = t.SourceAccountLast4,
                    externalReferenceId = t.ExternalReferenceId,
                    branchName = t.BranchName,
                    withdrawalDestinationType = t.WithdrawalDestinationType,
                    withdrawalDestinationLast4 = t.WithdrawalDestinationLast4,
                    decisionReason = t.DecisionReason,
                    balanceAfterSettlement = t.BalanceAfterSettlement,
                    decisionAt = t.DecisionAt,
                    bankConfirmationAt = t.BankConfirmationAt,
                    branchApprovalAt = t.BranchApprovalAt
                })
                .ToListAsync();

            var statement = transactions.Select(t => new
            {
                t.id,
                t.type,
                t.amount,
                t.status,
                t.description,
                reference = t.type == "Deposit"
                    ? $"SDP-{t.id.ToString("N")[..8].ToUpperInvariant()}"
                    : t.type == "Withdrawal"
                        ? $"WDR-{t.id.ToString("N")[..8].ToUpperInvariant()}"
                        : $"TXN-{t.id.ToString("N")[..8].ToUpperInvariant()}",
                t.date,
                t.isIncoming,
                t.fundingMethod,
                t.sourceBankName,
                t.sourceAccountLast4,
                t.externalReferenceId,
                t.branchName,
                t.withdrawalDestinationType,
                t.withdrawalDestinationLast4,
                t.decisionReason,
                t.balanceAfterSettlement,
                t.decisionAt,
                t.bankConfirmationAt,
                t.branchApprovalAt
            }).ToList();

            return Ok(new
            {
                accountNumber = account.AccountNumber,
                balance = account.Balance,
                totalTransactions = transactions.Count,
                transactions = statement
            });
        }
    }
}
