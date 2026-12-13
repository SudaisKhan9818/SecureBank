using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using SecurePay.Infrastructure.Data;

#nullable disable

namespace SecurePay.Infrastructure.Migrations;

[DbContext(typeof(AppDbContext))]
[Migration("20261130090000_LimitActiveCardsPerType")]
public partial class LimitActiveCardsPerType : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.AddColumn<DateTime>(
            name: "ClosedAt",
            table: "BankCards",
            type: "TEXT",
            nullable: true);

        // Normalize existing valid types, then preserve history while closing
        // all but the earliest active card of each type for each account.
        migrationBuilder.Sql("""
            UPDATE BankCards
            SET CardType = CASE
                WHEN lower(trim(CardType)) = 'debit' THEN 'Debit'
                WHEN lower(trim(CardType)) = 'credit' THEN 'Credit'
                ELSE CardType
            END
            WHERE lower(trim(CardType)) IN ('debit', 'credit');
            """);

        migrationBuilder.Sql("""
            UPDATE BankCards
            SET IsActive = 0, IsFrozen = 1
            WHERE Id IN (
                SELECT Id FROM (
                    SELECT Id,
                           ROW_NUMBER() OVER (
                               PARTITION BY BankAccountId, CardType
                               ORDER BY CreatedAt ASC, Id ASC
                           ) AS row_num
                    FROM BankCards
                    WHERE IsActive = 1 AND CardType IN ('Debit', 'Credit')
                ) ranked
                WHERE row_num > 1
            );
            """);

        migrationBuilder.DropIndex(
            name: "IX_BankCards_BankAccountId",
            table: "BankCards");

        migrationBuilder.CreateIndex(
            name: "IX_BankCards_OneActiveTypePerAccount",
            table: "BankCards",
            columns: new[] { "BankAccountId", "CardType" },
            unique: true,
            filter: "\"IsActive\" = 1 AND (\"CardType\" = 'Debit' OR \"CardType\" = 'Credit')");
    }

    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropIndex(
            name: "IX_BankCards_OneActiveTypePerAccount",
            table: "BankCards");

        migrationBuilder.CreateIndex(
            name: "IX_BankCards_BankAccountId",
            table: "BankCards",
            column: "BankAccountId");

        migrationBuilder.DropColumn(
            name: "ClosedAt",
            table: "BankCards");
    }
}
