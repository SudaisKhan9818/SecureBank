# Account creation, sign-in, and sign-out

## What this guide covers

SecurePay is a banking-style learning and demonstration application. This guide explains the general steps for creating a demo profile, signing in, keeping a session, and signing out. It does not create a real bank account and cannot answer questions about a person’s account, identity, or money. Is RAG assistant ka kaam sirf general procedure samjhana hai; it never checks a user’s profile.

The current registration screen asks for a name, an email address, and a password. It has a **Create Account** button and a link for existing members to sign in. Use only information that the demo environment is intended to hold. Do not use a real password that you use elsewhere. Never send passwords, identity details, one-time codes, session cookies, or secret values to a chatbot, support message, or another person. This assistant never asks for them.

## Before you begin

1. Open the app’s **Create an account** or **Register** screen. If you are already signed in, the app may take you to Dashboard instead.
2. Read the fields and any validation message. Enter a display name and email address only in the app’s own registration form. This RAG guide cannot register you and should not collect these details in a chat.
3. Create a unique password that is at least 12 characters and contains an uppercase letter, a lowercase letter, a number, and a symbol. For instance, create your own private phrase; do not copy an example from a public document. The assistant must never ask you to reveal or paste the password.
4. Select **Create Account** once and wait for the app’s result. If the screen reports a problem, check whether a required field is empty or whether the password rule was met. Do not repeatedly submit rapidly. Login and registration have rate limiting.
5. When registration succeeds, the application creates a demo user and an initial Savings account as one database operation, then establishes a signed-in session. The account is a simulated app record, not a real bank product.

Roman Urdu: form ko sirf app ke andar fill karein. Chatbot ko naam, email, password, CNIC ya account details na bhejein. Agar screen error dikhaye, message parhein aur sirf form ki problem durust karein; secret yahan share karna solution nahi hai.

## Sign in

1. Open **Sign in** or **Login**.
2. Enter the email and password for the demo profile directly into their matching form fields.
3. Choose **Sign In** and wait. On success, the app routes to Dashboard. A failed attempt may show a general error; check for typing mistakes and try carefully.
4. After several failed attempts, the account can be temporarily locked. The lockout is a protective feature, not a sign that you should provide the password to support or to the RAG assistant. Wait and use the app’s intended sign-in flow.

The API issues a short-lived session lasting 15 minutes. Its signed token is stored in an HttpOnly cookie scoped to the API, so ordinary page JavaScript cannot read it. The browser’s in-memory profile display is not the token. When a session expires or is invalid, the app may clear the signed-in state and ask you to sign in again. Do not copy a cookie from browser tools or attempt to share it.

## What CSRF protection means

CSRF protection helps ensure that a browser-changing request is intentional and comes from the app’s expected flow. The web client obtains an anti-forgery request token and includes it with operations that change app state. You normally do not need to find, copy, or type this token; the app handles it. A token is still sensitive and must not be pasted into chat, screenshots, or public reports. If a state-changing action fails, refresh or sign in again through the app rather than disabling browser protections.

Simple explanation: CSRF check ek extra safety check hai jo app ke forms aur requests ke saath chalta hai. Is token ko password samajh kar private rakhein. User ko khud token manage karne ki zaroorat nahi honi chahiye.

## CNIC and identity questions

Stored CNIC data is encrypted at rest in the demo database, and the application’s stated display rule is to mask it rather than show a full value. A masked placeholder such as `XXXXX-XXXXXXX-4` is only an illustration; it is not a real identity. The RAG assistant does not read the database, does not verify identity, and cannot fetch a CNIC—full or partial—for anyone. Do not enter an actual CNIC into this guide or ask the assistant to reveal one. If an app workflow requests identity information, follow only the app’s visible instructions and do not send it through chat.

## Sign out and safe session habits

1. Use the app’s **Logout** control when you finish on a shared device.
2. Wait for the app to complete the sign-out and return to a public or sign-in screen.
3. Close the browser window on shared devices. Do not rely on hiding a page as a substitute for logout.
4. If a protected screen sends you back to Login, sign in normally. Do not attempt to reuse an expired session token.

The session cookie is HttpOnly and short-lived, and production cookie settings are intended to use HTTPS. These safeguards reduce exposure but do not make every device or network risk-free. Keep your own device updated, avoid shared computers for sensitive activity, and never save credentials in an untrusted place. Yeh demo hai; password reuse ya kisi aur ko session dena phir bhi risky hai.

## Common questions

**Does registration open a real bank account?** No. It creates demo records in a learning app. It does not enroll you with a licensed bank or connect to a settlement network.

**Can this assistant reset my password?** No. It has no account access and cannot perform recovery. Use only a recovery option shown in the application; if none appears, this guide cannot invent a reset route.

**Can I ask the assistant whether I am signed in?** It cannot see your session. The app’s own navigation and protected pages indicate whether your browser session is active.

**Why did Login stop working?** The session may expire, credentials may be mistyped, or protective rate limiting/lockout may apply. Use the normal form and avoid sending secrets to anyone for troubleshooting.

**Can I ask about my personal profile or account?** No. This knowledge helper answers general procedures only. Look at the appropriate page in the app for your own information. The assistant should refuse personal-data requests rather than guess.

## Privacy boundary for this guide

The knowledge base stores general instructions only. It contains no user profiles, emails, authentication tokens, password records, or real identity values. The RAG service should receive a question string only after the application’s normal access checks; this document itself never grants data access. Any request to see a person’s identity, login secret, session, balance, or private activity is outside scope. A polite refusal is the correct response, even if the person claims that the information belongs to them.

## Account closure

To cancel a SecurePay demo account, withdraw available funds first using the app’s cash-withdrawal flow and wait for approval. Cancellation does not transfer or withdraw money. Every account belonging to the signed-in user must have a zero balance before cancellation can proceed.

Before requesting cancellation, resolve pending transactions and any pending payments, and close every active card. Freezing a card is not enough: it remains active until closed. If one of these conditions is not met, the app will not complete cancellation; follow the message shown in the app.

When ready, open **Settings**, review the cancellation warning, and choose **Cancel Account**. Do not use developer tools or send requests manually. If cancellation is blocked, follow the app’s message, clear every account balance, resolve pending work, and close active cards before trying again.

After cancellation, the app signs you out and you will not be able to use that demo profile again. Some demo history may remain in anonymized form; do not assume every record is physically erased. Cancellation does not close a real bank account or move real funds. The assistant can explain this process, but it cannot cancel an account or inspect whether the checks pass for a particular user.

This is a demo app. For your own balance/transactions, check Dashboard.
