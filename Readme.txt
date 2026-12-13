SECUREPAY / SECUREBANK - PROJECT ARCHITECTURE AND TEAM HANDOVER
Last reviewed: 2026-11-30

======================================================================
1. PROJECT PURPOSE AND CURRENT STATUS
======================================================================

SecurePay is a banking-style learning/demo application. It has a Next.js
web interface and a .NET 10 REST API. The API stores demo users, accounts,
cards, transactions, invoices and payments in SQLite through Entity
Framework Core.

Important: this is not a licensed bank, does not connect to Raast/IBFT,
payment processors, ATM networks or real bank clearing systems, and must
not be used to hold real customer funds or identity data. Funding and
withdrawal approvals simulate operational review by an administrator.
The software has build and dependency checks, but has not received an
independent penetration test or a live end-to-end security certification.

======================================================================
2. TOP-LEVEL PROJECT MAP
======================================================================

SecurePayWebInterface/   Next.js frontend (pages, shared UI, API client)
SecurePay.API/           ASP.NET Core Web API (HTTP endpoints and startup)
SecurePay.Domain/        Core entities and domain model
SecurePay.Infrastructure/EF Core persistence, migrations and services
scripts/                 Explicitly invoked database maintenance scripts
README.md                Database and deployment notes
Readme.txt               This project and team handover document

Architecture direction:

  Browser -> Next.js UI -> lib/api.ts -> ASP.NET API controllers
           -> Domain entities / Infrastructure services
           -> AppDbContext (EF Core) -> SQLite

Domain contains entities and should not depend on API or Infrastructure.
Infrastructure implements persistence and supporting services for the
API. The API is the HTTP boundary and composes the other projects. Frontend
files belong under SecurePayWebInterface and should not contain backend
domain or database logic.

======================================================================
3. FRONTEND - SecurePayWebInterface
======================================================================

Technology:
- Next.js 16 App Router, React 19, TypeScript
- Tailwind CSS 4 and shared CSS variables in app/theme.css
- Lucide React icons; Framer Motion is installed
- Browser API access is centralized in lib/api.ts

Folders and main files:
- app/*/page.tsx: dashboard, accounts, transactions, cards, send money,
  add money, payments, analytics, settings, login, registration and admin
  settlement screens.
- app/layout.tsx: root layout; mounts the shared AppFrame.
- components/AppFrame.tsx: common authenticated shell, sidebar and mobile
  navigation; checks the cookie-backed session on application startup.
- components/Sidebar.tsx and Topbar.tsx: navigation, profile summary,
  balance, search and logout controls.
- components/ui/index.tsx: shared Card, Button, Badge, Input and page
  header components.
- components/BankCard.tsx: reusable card visual; actual card data is loaded
  from the API on authenticated pages.
- lib/api.ts: API URL, credentialed fetch, JSON/error handling, CSRF header
  and typed endpoint helper functions.
- lib/auth.ts: in-memory session/profile state, initial session bootstrap,
  route protection and session-change notifications.
- lib/theme.ts: theme preference. This is a non-secret display setting.
- lib/transaction-search.ts: in-memory transaction search query.
- app/theme.css and app/globals.css: global palette and component styling.

The API URL comes from NEXT_PUBLIC_API_URL. Local development defaults to
http://localhost:5091/api. A production build must be supplied the HTTPS
API URL before building/deploying; never deploy a bundle configured for
localhost.

Authentication credentials, email and profile data are not stored in
localStorage. Theme preference is the only current persistent browser
setting. Older token/profile/email/name keys are removed during startup.
The browser sends requests with credentials included; the API session
cookie is inaccessible to JavaScript.

======================================================================
4. BACKEND PROJECTS
======================================================================

SecurePay.API (ASP.NET Core Web API):
- Program.cs configures required keys, CORS, JWT bearer validation,
  HttpOnly cookie extraction, CSRF validation, rate limiting, authorization,
  API response headers, SQLite and OpenAPI.
- Controllers/ is the HTTP boundary: AuthController,
  BankAccountController, BankCardController, TransactionController,
  InvoiceController and PaymentController.
- DTOs/ defines request objects for auth, transactions, invoices and
  payments.
- API actions are protected by a default authenticated-user policy. Public
  exceptions are explicitly limited to authentication and CSRF-token
  acquisition. Admin settlement actions additionally require the
  TopAdmin role.
- OpenAPI is mapped only in Development.

SecurePay.Domain:
- Entities/User.cs: user identity, password hash, role and security state.
- Entities/BankAccount.cs: owner, account number, balance, currency and KYC
  state.
- Entities/BankTransaction.cs: ledger/request data and settlement audit
  fields.
- Entities/BankCard.cs: encrypted card number, last four digits, holder,
  expiry and card status. CVV is not stored.
- Entities/Invoice.cs and Payment.cs: legacy invoice-payment model.

SecurePay.Infrastructure:
- Data/AppDbContext.cs: EF Core DbSets, indexes, unique constraints and
  entity relationships.
- Migrations/: versioned schema changes. Database.Migrate() runs
  automatically in Development; production migrations are intended to be
  applied as a controlled release operation.
- Services/JwtService.cs: short-lived signed JWT creation.
- Services/EncryptionService.cs: AES-GCM encryption/decryption for CNIC
  values using a separately configured key.
- Services/FraudService.cs: basic rules for the legacy invoice payment
  path (amount and payment velocity checks).

======================================================================
5. AUTHENTICATION AND SESSION FLOW
======================================================================

1. Login or registration obtains a CSRF request token from GET
   /api/Auth/csrf.
2. POST /api/Auth/login or /api/Auth/register verifies/creates the user.
   Passwords are hashed with BCrypt. Registration creates a User and their
   initial Savings account inside one database transaction.
3. The API sets a 15-minute JWT in the HttpOnly SecurePay.Session cookie.
   It is HttpOnly, scoped to /api and SameSite=Lax. Production sets Secure;
   Development allows local HTTP.
4. JavaScript receives the user's display name/role, not the JWT. The
   frontend keeps profile/session state in memory and calls GET
   /api/Auth/session at startup to validate the cookie.
5. Mutating API calls include X-CSRF-TOKEN. The API validates antiforgery
   tokens on POST/PUT/PATCH/DELETE-style API requests. The client fetches a
   new token after identity changes.
6. Logout posts to /api/Auth/logout; the API expires the session cookie.
   Expired/invalid sessions are cleared from the in-memory UI state and
   protected pages route to /login.

JWT signing key, issuer, audience and CNIC encryption key are mandatory.
Never commit real keys. Login and registration are rate-limited by client
IP; account lockout is also tracked after failed logins. New registrations
require a 12-character password containing upper/lowercase letters, a
number and a symbol.

======================================================================
6. BANKING AND APPROVAL WORKFLOWS
======================================================================

Accounts and statement:
- GET /api/BankAccount/my-account returns only the authenticated user's
  account/profile summary.
- GET /api/BankAccount/balance returns their current balance.
- GET /api/BankAccount/statement returns transactions connected to their
  own account.

Cards:
- Each bank account may hold at most one active Debit and one active
  Credit card. The API validates the type and rejects another active card
  of a type; a filtered unique database index also prevents concurrent
  duplicate issuance.
- Closing a card uses DELETE /api/BankCard/{cardId}; this is a soft close
  that sets IsActive=false, freezes use and records ClosedAt. It retains
  the card row/history and frees that card type for a replacement.
- Freeze/unfreeze, detail retrieval and card payments are account-owner
  scoped. Card payment also checks active/unfrozen state at the balance
  debit update.

Add Money / funding request:
- POST /api/Transaction/funding-request records a positive amount request;
  it does not credit the balance.
- Raast/IBFT demo requests start PendingBank. A TopAdmin action records a
  simulated bank confirmation and moves the request to PendingBranch.
- A second TopAdmin branch approval marks it Completed and credits the
  account. Branch-cash requests start PendingBranch.
- Rejections record a reason and do not credit funds.
- Every transition records an actor/time where supported by the model.
- The API never connects to a real bank; these actions simulate settlement.

Cash withdrawal request:
- POST /api/Transaction/cash-withdrawal-request validates amount and
  available balance, then records a pending request without immediate
  deduction.
- TopAdmin approval performs an atomic balance check/deduction. If funds
  are no longer sufficient, approval fails. Rejection does not change the
  balance.

Transfer, bill payment and card payment:
- Transfer and payment endpoints reject non-positive amounts and use
  database transactions/conditional balance updates to avoid taking an
  account below zero during concurrent operations.
- Transfer rejects the caller's own destination account.
- Idempotency keys and unique indexes are used to prevent repeat ledger
  operations. A duplicate race may return an error, but should not create a
  second committed ledger entry.

Administration:
- GET /api/Transaction/pending-requests and approval/rejection endpoints
  require the TopAdmin role.
- The admin queue includes customer identity and KYC information for
  review. Access to this data is highly sensitive and should be restricted
  to trusted operators. Admin accounts do not yet have MFA.

Legacy invoice endpoints:
- POST /api/Invoice, GET /api/Invoice/my, POST /api/Payment/pay and
  GET /api/Payment/my remain in the API. These are legacy invoice/payment
  flows and are not the Add Money settlement flow. They require review or
  removal before production use.

======================================================================
7. DATABASE AND ENTITY FRAMEWORK CORE
======================================================================

Development database: SecurePay.API/securepay.db. Relative SQLite paths
are resolved against the API project directory. Do not upload or commit
this file; it contains identity and financial demo data.

EF Core is used for:
- Mapping entity classes to database tables.
- Querying and updating records through AppDbContext.
- Enforcing relationships and unique indexes (email, account number,
  transaction/payment idempotency keys, invoice number).
- Applying versioned schema migrations.

Main tables: Users, BankAccounts, BankTransactions, BankCards, Invoices,
Payments, and __EFMigrationsHistory.

Inspect local data with DB Browser for SQLite only when needed. Avoid
manual balance edits; they can make the account balance inconsistent
with its transaction history. Use a backed-up disposable database for
security testing.

======================================================================
8. SECURITY CONTROLS CURRENTLY IN CODE
======================================================================

- BCrypt password hashing; no plaintext password storage.
- JWT issuer/audience/lifetime/signing-key checks; 15-minute token expiry.
- JWT held in HttpOnly cookie rather than browser-readable storage.
- CSRF antiforgery validation for API mutations.
- Exact credentialed CORS origins; production requires HTTPS origins.
- Default API authentication policy, explicit anonymous auth endpoints,
  and role checks on admin settlement operations.
- User/account ownership is included in account, statement, card, invoice
  and payment queries to reduce IDOR exposure.
- Positive amount checks, atomic/conditional debits, database transactions
  and idempotency indexes on financial operations.
- AES-GCM encryption for stored CNIC; card numbers encrypted at rest;
  card CVV is not stored.
- IP-based auth rate limiting and account lockout.
- No-store API response headers, nosniff, frame denial, referrer policy,
  permissions policy and production HSTS on the frontend.
- Local secrets and SQLite files are covered by the root .gitignore.
- Production requires explicit secrets/origins and an absolute database
  path on persistent storage. Production schema migration is not automatic
  by default.

These controls reduce risks; they do not prove that the application is
secure against every attacker. A build is not a penetration test.

======================================================================
9. REQUIRED DEPLOYMENT CONFIGURATION
======================================================================

Use the host's secret/configuration manager. Never place actual key values
in source control or screenshots.

Backend environment/configuration:
- ASPNETCORE_ENVIRONMENT=Production
- Jwt__Key: at least 32 random bytes (UTF-8 string).
- Jwt__Issuer and Jwt__Audience: stable deployment-specific values.
- Cnic__Key: Base64 encoding of exactly 32 random bytes. Keep a protected
  backup; losing it makes existing encrypted CNICs unreadable.
- Cors__AllowedOrigins__0: exact HTTPS frontend origin, e.g.
  https://app.example.com. Add separate indexed entries only when needed.
- ConnectionStrings__DefaultConnection: absolute path on persistent
  storage for the current SQLite provider.
- Database: use a managed production database before any real customers;
  configure encrypted backups and verify restore procedures.

Frontend:
- NEXT_PUBLIC_API_URL=https://api.example.com/api (set before building).
- Keep frontend and API on the same site, such as app.example.com and
  api.example.com, so the SameSite=Lax cookie works. Configure TLS at the
  trusted proxy and trust forwarded headers only from that proxy.

Release operation:
- Apply EF Core migrations once before application traffic using:
  dotnet ef database update --project SecurePay.API --startup-project SecurePay.API
- Do not enable Database:ApplyMigrationsAtStartup for a multi-instance
  production deployment.
- OpenAPI is only enabled in Development.

======================================================================
10. IMPORTANT PRODUCTION GAPS / TEAM ACTIONS
======================================================================

Do not describe this demo as bank-grade or deploy it for real money yet.
Before public real-user deployment, the team still needs at least:

- MFA for TopAdmin and all privileged accounts.
- Verified email/phone enrollment and secure account recovery.
- Step-up authentication before revealing full card numbers or viewing
  particularly sensitive identity data.
- Move off local SQLite to a managed, encrypted database with access
  controls, backups, point-in-time recovery and restore drills.
- A production-grade append-only ledger/reconciliation design; the current
  money movement is a demo simulation, not bank settlement.
- CSP review, trusted reverse-proxy/HTTPS configuration, centralized
  security logging/alerts, secret rotation and incident response.
- Independent penetration test and authorization/IDOR/CSRF/XSS testing in
  a disposable staging environment, plus regulatory/legal review.
- Review/remove legacy invoice/payment endpoints and any unused routes.
- Configure the Git repository at the SecurePay root or intentionally
  maintain separate frontend/backend repositories. At last inspection,
  Git's root was SecurePayWebInterface, not SecurePay; backend files were
  therefore outside that repository.

Never run attack tests against real customer data. Use a separate seeded
test database and test accounts; snapshot/back up data before destructive
tests.

======================================================================
11. PACKAGES AND WHAT THEY DO
======================================================================

Frontend dependencies (package.json):
- next, react, react-dom: routing, rendering and client UI.
- tailwindcss and @tailwindcss/turbopack: utility styling/build integration.
- lucide-react: interface icons.
- framer-motion: animation library (installed; use only where a page needs it).
- TypeScript and React/Node type packages: compile-time type checking.
- ESLint and eslint-config-next: lint tooling.

Backend packages (project files):
- Microsoft.AspNetCore.Authentication.JwtBearer: validate bearer JWTs;
  configured here to read the HttpOnly session cookie as well.
- Microsoft.EntityFrameworkCore.Sqlite: EF Core SQLite provider.
- Microsoft.EntityFrameworkCore.Design: design-time migration tooling.
- Microsoft.AspNetCore.OpenApi: development OpenAPI document.
- BCrypt.Net-Next: password hashing/verification.
- System.Security.Cryptography.Pkcs and built-in cryptography APIs:
  cryptographic support; CNIC encryption uses .NET AES-GCM APIs.
- FluentValidation and Polly are referenced by Infrastructure but are not
  currently wired into the API request pipeline/business flow.
- Serilog.AspNetCore is referenced, but Program.cs does not currently
  configure a Serilog logger. Do not assume structured audit logging is
  active just because the package exists.

======================================================================
12. BUILD AND LOCAL RUN COMMANDS
======================================================================

Frontend (from SecurePayWebInterface):
  npm install
  npm run dev
  npm run build

Backend (from SecurePay root):
  dotnet restore SecurePay.slnx
  dotnet run --project SecurePay.API
  dotnet build SecurePay.slnx

Local API base URL: http://localhost:5091/api (check
SecurePay.API/Properties/launchSettings.json if the local profile changes).
Development OpenAPI: http://localhost:5091/openapi/v1.json when the API is
running in Development.

Required Development secrets can be set with .NET user-secrets:
  dotnet user-secrets set "Jwt:Key" "<random value of at least 32 bytes>" --project SecurePay.API
  dotnet user-secrets set "Jwt:Issuer" "SecurePay.Local" --project SecurePay.API
  dotnet user-secrets set "Jwt:Audience" "SecurePay.LocalUsers" --project SecurePay.API
  dotnet user-secrets set "Cnic:Key" "<Base64-encoded 32-byte random key>" --project SecurePay.API

The API refuses to start when signing/encryption keys or required database
configuration are missing. Never paste actual key values into this shared
Readme.txt.

======================================================================
13. VERIFICATION NOTE
======================================================================

At the time of this handover, npm run build and dotnet build SecurePay.slnx
completed successfully. npm audit and the NuGet vulnerable-package check
reported no known vulnerable packages in their current configured sources.
These checks verify compilation/dependency advisories only. They do not
replace runtime flow testing, security testing or an independent audit.
