using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace SecurePay.Infrastructure.Migrations
{
    public partial class RemoveStoredCardCvv : Migration
    {
        protected override void Up(MigrationBuilder migrationBuilder) =>
            migrationBuilder.DropColumn(name: "CvvEncrypted", table: "BankCards");

        protected override void Down(MigrationBuilder migrationBuilder) =>
            throw new NotSupportedException("Stored CVV data must not be reintroduced.");
    }
}
