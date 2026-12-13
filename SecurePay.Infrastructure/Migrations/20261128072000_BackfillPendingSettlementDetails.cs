using Microsoft.EntityFrameworkCore.Migrations;

namespace SecurePay.Infrastructure.Migrations;

public partial class BackfillPendingSettlementDetails : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.Sql("""
            UPDATE BankTransactions
            SET FundingMethod = 'Raast/IBFT',
                SourceBankName = substr(
                    Description,
                    instr(Description, 'Bank: ') + 6,
                    instr(Description, ' | Source account: ') - instr(Description, 'Bank: ') - 6),
                SourceAccountLast4 = substr(
                    substr(
                        Description,
                        instr(Description, ' | Source account: ') + 19,
                        instr(Description, ' | Ref: ') - instr(Description, ' | Source account: ') - 19),
                    -4),
                ExternalReferenceId = substr(Description, instr(Description, ' | Ref: ') + 8),
                Description = 'Funding request via Raast/IBFT'
            WHERE Type = 'Deposit'
              AND Description LIKE 'Pending Raast/IBFT | Bank:% | Source account:% | Ref:%';

            UPDATE BankTransactions
            SET FundingMethod = 'Branch Cash',
                BranchName = substr(
                    Description,
                    instr(Description, 'Branch: ') + 8,
                    instr(Description, ' | Slip:') - instr(Description, 'Branch: ') - 8),
                Description = 'Cash deposit request at branch'
            WHERE Type = 'Deposit'
              AND Description LIKE 'Pending branch cash deposit | Branch:% | Slip:%';

            UPDATE BankTransactions
            SET WithdrawalDestinationType = 'Other Bank Account',
                WithdrawalDestinationLast4 = substr(
                    substr(
                        Description,
                        instr(Description, ' | Destination account: ') + length(' | Destination account: '),
                        instr(Description, ' | Details: ') - instr(Description, ' | Destination account: ') - length(' | Destination account: ')),
                    -4),
                Description = 'Transfer-out request to another bank'
            WHERE Type = 'Withdrawal'
              AND Description LIKE 'Pending transfer out | Destination account:%';

            UPDATE BankTransactions
            SET WithdrawalDestinationType = 'ATM',
                Description = 'Cash withdrawal request to ATM'
            WHERE Type = 'Withdrawal'
              AND Description LIKE 'Pending cash withdrawal | Destination: ATM%';
            """);
    }

    protected override void Down(MigrationBuilder migrationBuilder)
    {
        // Redacted account numbers cannot be reconstructed safely.
    }
}
