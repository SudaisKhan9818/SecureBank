using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace SecurePay.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddPendingSettlementDetails : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<decimal>(
                name: "BalanceAfterSettlement",
                table: "BankTransactions",
                type: "decimal(18,2)",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "BranchName",
                table: "BankTransactions",
                type: "TEXT",
                maxLength: 100,
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "DecisionAt",
                table: "BankTransactions",
                type: "TEXT",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "DecisionReason",
                table: "BankTransactions",
                type: "TEXT",
                maxLength: 200,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ExternalReferenceId",
                table: "BankTransactions",
                type: "TEXT",
                maxLength: 50,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "FundingMethod",
                table: "BankTransactions",
                type: "TEXT",
                maxLength: 20,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "SourceAccountLast4",
                table: "BankTransactions",
                type: "TEXT",
                maxLength: 4,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "SourceBankName",
                table: "BankTransactions",
                type: "TEXT",
                maxLength: 60,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "WithdrawalDestinationLast4",
                table: "BankTransactions",
                type: "TEXT",
                maxLength: 4,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "WithdrawalDestinationType",
                table: "BankTransactions",
                type: "TEXT",
                maxLength: 20,
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "BalanceAfterSettlement",
                table: "BankTransactions");

            migrationBuilder.DropColumn(
                name: "BranchName",
                table: "BankTransactions");

            migrationBuilder.DropColumn(
                name: "DecisionAt",
                table: "BankTransactions");

            migrationBuilder.DropColumn(
                name: "DecisionReason",
                table: "BankTransactions");

            migrationBuilder.DropColumn(
                name: "ExternalReferenceId",
                table: "BankTransactions");

            migrationBuilder.DropColumn(
                name: "FundingMethod",
                table: "BankTransactions");

            migrationBuilder.DropColumn(
                name: "SourceAccountLast4",
                table: "BankTransactions");

            migrationBuilder.DropColumn(
                name: "SourceBankName",
                table: "BankTransactions");

            migrationBuilder.DropColumn(
                name: "WithdrawalDestinationLast4",
                table: "BankTransactions");

            migrationBuilder.DropColumn(
                name: "WithdrawalDestinationType",
                table: "BankTransactions");
        }
    }
}
