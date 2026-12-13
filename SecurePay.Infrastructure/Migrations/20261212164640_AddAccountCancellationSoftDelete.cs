using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace SecurePay.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddAccountCancellationSoftDelete : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<bool>(
                name: "IsDeleted",
                table: "Users",
                type: "INTEGER",
                nullable: false,
                defaultValue: false);

            migrationBuilder.CreateTable(
                name: "AccountCancellationAudits",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "TEXT", nullable: false),
                    CancelledUserId = table.Column<Guid>(type: "TEXT", nullable: false),
                    CancelledAtUtc = table.Column<DateTimeOffset>(type: "TEXT", nullable: false),
                    AffectedAccountCount = table.Column<int>(type: "INTEGER", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_AccountCancellationAudits", x => x.Id);
                });

            migrationBuilder.CreateIndex(
                name: "IX_AccountCancellationAudits_CancelledUserId_CancelledAtUtc",
                table: "AccountCancellationAudits",
                columns: new[] { "CancelledUserId", "CancelledAtUtc" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "AccountCancellationAudits");

            migrationBuilder.DropColumn(
                name: "IsDeleted",
                table: "Users");
        }
    }
}
