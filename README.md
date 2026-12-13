# SecurePay

## SQLite database

The API's local database is `SecurePay.API/securepay.db`. Relative SQLite paths are resolved against the API project directory. Development applies EF Core migrations on startup. Production must run migrations as a controlled release step; do not enable automatic migrations on every application instance.

To inspect it with DB Browser for SQLite:

1. Open DB Browser for SQLite.
2. Choose **Open Database**.
3. Select `SecurePay.API/securepay.db`.
4. Use the **Browse Data** tab to select a table. Avoid editing account balances or transaction rows directly.

Tables:

- `Users`: account holder identity, login hash, and role.
- `BankAccounts`: account number, owner, status, KYC state, and current balance.
- `BankTransactions`: deposits, transfers, withdrawals, funding requests, and payment ledger rows.
- `BankCards`: encrypted card number, last four digits, holder, expiry, and card state. CVV is not stored.
- `Invoices` and `Payments`: legacy invoice-payment records.
- `__EFMigrationsHistory`: EF Core schema migration history.

The database contains sensitive financial and identity data. Do not share or commit the database file.

## Security configuration before deployment

The API intentionally refuses to start in Production unless cryptographic keys and the exact frontend origins are configured. Supply these through the hosting provider's secret/environment-variable manager; never commit actual values:

- `ASPNETCORE_ENVIRONMENT=Production`
- `Jwt__Key`: at least 32 random bytes represented as UTF-8 text.
- `Jwt__Issuer` and `Jwt__Audience`: fixed deployment-specific values.
- `Cnic__Key`: Base64 encoding of exactly 32 random bytes. Back it up securely; losing it makes encrypted CNIC data unreadable.
- `Cors__AllowedOrigins__0`: exact HTTPS frontend origin, with additional indexed entries only for trusted frontend origins. Wildcards are not supported.
- `ConnectionStrings__DefaultConnection`: absolute path to a persistent database volume.
- Frontend `NEXT_PUBLIC_API_URL`: HTTPS API base URL ending in `/api`.

The frontend and API must be deployed on the same site (for example, `app.example.com` and `api.example.com`) for the `SameSite=Lax` session cookie to work reliably. Terminate TLS at the trusted hosting proxy, forward HTTPS correctly, and configure ASP.NET forwarded headers to trust only that proxy. Keep production API documentation disabled.

Apply pending EF Core migrations once as a release operation, before directing application traffic: `dotnet ef database update --project SecurePay.API --startup-project SecurePay.API`. Do not set `Database:ApplyMigrationsAtStartup=true` for a multi-instance deployment.

The current database provider is SQLite. Treat this project as a demo until it is moved to a managed production database with encrypted storage, backups/point-in-time recovery, monitored migrations, and tested restore procedures. A production bank deployment also needs independent security testing, administrator MFA, verified account recovery, email/phone verification, audit monitoring, incident response, and review of local regulatory requirements. The current approval flow is a simulation and does not connect to a clearing network.

## Demo ledger cleanup

`python scripts/clean_oversized_demo_transactions.py` previews successful deposits/withdrawals above PKR 100,000. Add `--apply` to remove matching ledger rows and reverse their balance effects. It stops unless exactly two user records exist and never deletes users.
# Spending tools

The demo now supports transaction categories, monthly summaries, explainable spending alerts, reminders, and filtered transaction search. These routes use the authenticated session; mutation requests require the existing `X-CSRF-TOKEN` header.

| Feature | Endpoint |
|---|---|
| Category totals | `GET /api/Transaction/by-category?year=2026&month=12` |
| Correct category | `PATCH /api/Transaction/{id}/category` with `{ "category": "Food", "merchantName": "Cafe" }` |
| Monthly summary | `GET /api/BankAccount/statement-summary?year=2026&month=12` |
| Search transactions | `GET /api/Transaction/search?query=failed&category=Food&status=Failed&minAmount=1000&maxAmount=5000&from=2026-12-01&to=2026-12-31&page=1&pageSize=20` |
| Alerts | `GET /api/Transaction/alerts`, `GET /api/Transaction/alerts/unread-count`, `POST /api/Transaction/alerts/{id}/read` |
| Bill reminders | `POST/GET /api/BillReminder`, `PATCH /api/BillReminder/{id}/paid`, `DELETE /api/BillReminder/{id}` |

For a manual smoke test, sign in through the web UI, create a bill under **Bills**, review the current month under **Analytics**, correct a transaction category under **Transactions**, and check **Alerts** after a large or late transaction. API mutations need the CSRF token returned by `/api/Auth/csrf` and the signed-in cookie.

## Web and RAG deployment

Vercel hosts the Next.js frontend only. The .NET API and LangGraph/FastAPI RAG service must also be deployed separately; RAG requires a persistent volume for Chroma and HTTPS server-to-server configuration. Follow [rag-service/DEPLOYMENT.md](./rag-service/DEPLOYMENT.md) before enabling the assistant in Production.
