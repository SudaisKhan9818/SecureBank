using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace SecurePay.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddTransactionCategorization : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_BankTransactions_FromAccountId",
                table: "BankTransactions");

            migrationBuilder.DropIndex(
                name: "IX_BankTransactions_ToAccountId",
                table: "BankTransactions");

            migrationBuilder.AddColumn<string>(
                name: "Category",
                table: "BankTransactions",
                type: "TEXT",
                maxLength: 50,
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "IsRecurring",
                table: "BankTransactions",
                type: "INTEGER",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<string>(
                name: "MerchantName",
                table: "BankTransactions",
                type: "TEXT",
                maxLength: 100,
                nullable: true);

            migrationBuilder.CreateTable(
                name: "BillReminders",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "TEXT", nullable: false),
                    UserId = table.Column<Guid>(type: "TEXT", nullable: false),
                    Title = table.Column<string>(type: "TEXT", maxLength: 100, nullable: false),
                    Category = table.Column<string>(type: "TEXT", maxLength: 50, nullable: false),
                    Amount = table.Column<decimal>(type: "decimal(18,2)", nullable: false),
                    DueDate = table.Column<DateTime>(type: "TEXT", nullable: false),
                    IsPaid = table.Column<bool>(type: "INTEGER", nullable: false),
                    IsRecurring = table.Column<bool>(type: "INTEGER", nullable: false),
                    Recurrence = table.Column<string>(type: "TEXT", maxLength: 20, nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "TEXT", nullable: false),
                    PaidAt = table.Column<DateTime>(type: "TEXT", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_BillReminders", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "FraudAlerts",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "TEXT", nullable: false),
                    UserId = table.Column<Guid>(type: "TEXT", nullable: false),
                    TransactionId = table.Column<Guid>(type: "TEXT", nullable: true),
                    AlertType = table.Column<string>(type: "TEXT", maxLength: 30, nullable: false),
                    Severity = table.Column<string>(type: "TEXT", maxLength: 20, nullable: false),
                    Message = table.Column<string>(type: "TEXT", maxLength: 500, nullable: false),
                    IsRead = table.Column<bool>(type: "INTEGER", nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "TEXT", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_FraudAlerts", x => x.Id);
                });

            migrationBuilder.CreateIndex(
                name: "IX_BankTransactions_FromAccountId_Category_CreatedAt",
                table: "BankTransactions",
                columns: new[] { "FromAccountId", "Category", "CreatedAt" });

            migrationBuilder.CreateIndex(
                name: "IX_BankTransactions_ToAccountId_Category_CreatedAt",
                table: "BankTransactions",
                columns: new[] { "ToAccountId", "Category", "CreatedAt" });

            migrationBuilder.CreateIndex(
                name: "IX_BillReminders_UserId_DueDate_IsPaid",
                table: "BillReminders",
                columns: new[] { "UserId", "DueDate", "IsPaid" });

            migrationBuilder.CreateIndex(
                name: "IX_FraudAlerts_UserId_CreatedAt",
                table: "FraudAlerts",
                columns: new[] { "UserId", "CreatedAt" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "BillReminders");

            migrationBuilder.DropTable(
                name: "FraudAlerts");

            migrationBuilder.DropIndex(
                name: "IX_BankTransactions_FromAccountId_Category_CreatedAt",
                table: "BankTransactions");

            migrationBuilder.DropIndex(
                name: "IX_BankTransactions_ToAccountId_Category_CreatedAt",
                table: "BankTransactions");

            migrationBuilder.DropColumn(
                name: "Category",
                table: "BankTransactions");

            migrationBuilder.DropColumn(
                name: "IsRecurring",
                table: "BankTransactions");

            migrationBuilder.DropColumn(
                name: "MerchantName",
                table: "BankTransactions");

            migrationBuilder.CreateIndex(
                name: "IX_BankTransactions_FromAccountId",
                table: "BankTransactions",
                column: "FromAccountId");

            migrationBuilder.CreateIndex(
                name: "IX_BankTransactions_ToAccountId",
                table: "BankTransactions",
                column: "ToAccountId");
        }
    }
}
