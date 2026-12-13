using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace SecurePay.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddTwoStageSettlementAudit : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateTime>(
                name: "BankConfirmationAt",
                table: "BankTransactions",
                type: "TEXT",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "BankConfirmedByUserId",
                table: "BankTransactions",
                type: "TEXT",
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "BranchApprovalAt",
                table: "BankTransactions",
                type: "TEXT",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "BranchApprovedByUserId",
                table: "BankTransactions",
                type: "TEXT",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "DecisionByUserId",
                table: "BankTransactions",
                type: "TEXT",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_BankTransactions_BankConfirmedByUserId",
                table: "BankTransactions",
                column: "BankConfirmedByUserId");

            migrationBuilder.CreateIndex(
                name: "IX_BankTransactions_BranchApprovedByUserId",
                table: "BankTransactions",
                column: "BranchApprovedByUserId");

            migrationBuilder.CreateIndex(
                name: "IX_BankTransactions_DecisionByUserId",
                table: "BankTransactions",
                column: "DecisionByUserId");

            migrationBuilder.AddForeignKey(
                name: "FK_BankTransactions_Users_BankConfirmedByUserId",
                table: "BankTransactions",
                column: "BankConfirmedByUserId",
                principalTable: "Users",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_BankTransactions_Users_BranchApprovedByUserId",
                table: "BankTransactions",
                column: "BranchApprovedByUserId",
                principalTable: "Users",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_BankTransactions_Users_DecisionByUserId",
                table: "BankTransactions",
                column: "DecisionByUserId",
                principalTable: "Users",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.Sql("""
                UPDATE BankTransactions
                SET Status = CASE
                    WHEN FundingMethod = 'Raast/IBFT' THEN 'PendingBank'
                    ELSE 'PendingBranch'
                END
                WHERE Type = 'Deposit' AND Status = 'Pending';
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("""
                UPDATE BankTransactions
                SET Status = 'Pending'
                WHERE Type = 'Deposit' AND (Status = 'PendingBank' OR Status = 'PendingBranch');
                """);

            migrationBuilder.DropForeignKey(
                name: "FK_BankTransactions_Users_BankConfirmedByUserId",
                table: "BankTransactions");

            migrationBuilder.DropForeignKey(
                name: "FK_BankTransactions_Users_BranchApprovedByUserId",
                table: "BankTransactions");

            migrationBuilder.DropForeignKey(
                name: "FK_BankTransactions_Users_DecisionByUserId",
                table: "BankTransactions");

            migrationBuilder.DropIndex(
                name: "IX_BankTransactions_BankConfirmedByUserId",
                table: "BankTransactions");

            migrationBuilder.DropIndex(
                name: "IX_BankTransactions_BranchApprovedByUserId",
                table: "BankTransactions");

            migrationBuilder.DropIndex(
                name: "IX_BankTransactions_DecisionByUserId",
                table: "BankTransactions");

            migrationBuilder.DropColumn(
                name: "BankConfirmationAt",
                table: "BankTransactions");

            migrationBuilder.DropColumn(
                name: "BankConfirmedByUserId",
                table: "BankTransactions");

            migrationBuilder.DropColumn(
                name: "BranchApprovalAt",
                table: "BankTransactions");

            migrationBuilder.DropColumn(
                name: "BranchApprovedByUserId",
                table: "BankTransactions");

            migrationBuilder.DropColumn(
                name: "DecisionByUserId",
                table: "BankTransactions");
        }
    }
}
