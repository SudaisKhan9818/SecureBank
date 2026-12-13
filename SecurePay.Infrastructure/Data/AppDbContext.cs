using Microsoft.EntityFrameworkCore;
using SecurePay.Domain.Entities;

namespace SecurePay.Infrastructure.Data
{
    public class AppDbContext : DbContext
    {
        public AppDbContext(DbContextOptions<AppDbContext> options) : base(options)
        {
        }

        // ===== PURANE TABLES - Abhi rehne do, baad me delete karenge =====
        public DbSet<User> Users => Set<User>();
        public DbSet<Invoice> Invoices => Set<Invoice>();
        public DbSet<Payment> Payments => Set<Payment>();

        // ===== NAYE BANK TABLES - STEP 1 wale =====
        public DbSet<BankAccount> BankAccounts => Set<BankAccount>();
        public DbSet<BankTransaction> BankTransactions => Set<BankTransaction>();
        public DbSet<BankCard> BankCards => Set<BankCard>();
        public DbSet<FraudAlert> FraudAlerts => Set<FraudAlert>();
        public DbSet<BillReminder> BillReminders => Set<BillReminder>();
        public DbSet<AccountCancellationAudit> AccountCancellationAudits => Set<AccountCancellationAudit>();

        protected override void OnModelCreating(ModelBuilder modelBuilder)
        {
            base.OnModelCreating(modelBuilder);

            // --- User ---
            modelBuilder.Entity<User>(entity =>
            {
                entity.HasKey(u => u.Id);
                entity.HasIndex(u => u.Email).IsUnique();
                entity.Property(u => u.Name).IsRequired().HasMaxLength(100);
                entity.Property(u => u.Email).IsRequired().HasMaxLength(150);
                entity.Property(u => u.PasswordHash).IsRequired();
            });

            // --- BankAccount ---
            modelBuilder.Entity<BankAccount>(entity =>
            {
                entity.HasKey(b => b.Id);
                entity.HasIndex(b => b.AccountNumber).IsUnique();
                entity.Property(b => b.Balance).HasColumnType("decimal(18,2)");

                // Ek User ke bohot saare Accounts
                entity.HasOne(b => b.User)
                      .WithMany(u => u.BankAccounts)
                      .HasForeignKey(b => b.UserId)
                      .OnDelete(DeleteBehavior.Cascade);
            });

            // --- BankTransaction ---
            modelBuilder.Entity<BankTransaction>(entity =>
            {
                entity.HasKey(t => t.Id);
                entity.HasIndex(t => t.IdempotencyKey).IsUnique();
                entity.HasIndex(t => new { t.FromAccountId, t.Category, t.CreatedAt });
                entity.HasIndex(t => new { t.ToAccountId, t.Category, t.CreatedAt });
                entity.Property(t => t.Amount).HasColumnType("decimal(18,2)");
                entity.Property(t => t.BalanceAfterSettlement).HasColumnType("decimal(18,2)");

                // FromAccount - Delete pe null ho jaye, history na delete ho
                entity.HasOne(t => t.FromAccount)
                      .WithMany()
                      .HasForeignKey(t => t.FromAccountId)
                      .OnDelete(DeleteBehavior.Restrict);

                entity.HasOne(t => t.ToAccount)
                      .WithMany()
                      .HasForeignKey(t => t.ToAccountId)
                      .OnDelete(DeleteBehavior.Restrict);

                entity.HasOne(t => t.DecisionByUser)
                      .WithMany()
                      .HasForeignKey(t => t.DecisionByUserId)
                      .OnDelete(DeleteBehavior.Restrict);

                entity.HasOne(t => t.BankConfirmedByUser)
                      .WithMany()
                      .HasForeignKey(t => t.BankConfirmedByUserId)
                      .OnDelete(DeleteBehavior.Restrict);

                entity.HasOne(t => t.BranchApprovedByUser)
                      .WithMany()
                      .HasForeignKey(t => t.BranchApprovedByUserId)
                      .OnDelete(DeleteBehavior.Restrict);
            });

            modelBuilder.Entity<FraudAlert>().HasIndex(a => new { a.UserId, a.CreatedAt });
            modelBuilder.Entity<AccountCancellationAudit>(entity =>
            {
                entity.HasKey(a => a.Id);
                entity.HasIndex(a => new { a.CancelledUserId, a.CancelledAtUtc });
            });
            modelBuilder.Entity<BillReminder>().Property(b => b.Amount).HasColumnType("decimal(18,2)");
            modelBuilder.Entity<BillReminder>().HasIndex(b => new { b.UserId, b.DueDate, b.IsPaid });

            // --- BankCard ---
            modelBuilder.Entity<BankCard>(entity =>
            {
                entity.HasKey(c => c.Id);
                entity.HasIndex(c => new { c.BankAccountId, c.CardType })
                      .IsUnique()
                      .HasDatabaseName("IX_BankCards_OneActiveTypePerAccount")
                      .HasFilter("\"IsActive\" = 1 AND (\"CardType\" = 'Debit' OR \"CardType\" = 'Credit')");

                entity.HasOne(c => c.BankAccount)
                      .WithMany(b => b.Cards)
                      .HasForeignKey(c => c.BankAccountId)
                      .OnDelete(DeleteBehavior.Cascade);
            });

            // --- Invoice (PURANA) ---
            modelBuilder.Entity<Invoice>(entity =>
            {
                entity.HasKey(i => i.Id);
                entity.HasIndex(i => i.InvoiceNumber).IsUnique();
                entity.Property(i => i.Amount).HasColumnType("decimal(18,2)");

                entity.HasOne(i => i.User)
                      .WithMany()
                      .HasForeignKey(i => i.UserId)
                      .OnDelete(DeleteBehavior.Cascade);
            });

            // --- Payment (PURANA) ---
            modelBuilder.Entity<Payment>(entity =>
            {
                entity.HasKey(p => p.Id);
                entity.HasIndex(p => p.IdempotencyKey).IsUnique();
                entity.Property(p => p.Amount).HasColumnType("decimal(18,2)");

                entity.HasOne(p => p.Invoice)
                      .WithMany(i => i.Payments)
                      .HasForeignKey(p => p.InvoiceId)
                      .OnDelete(DeleteBehavior.Cascade);
            });
        }
    }
}
