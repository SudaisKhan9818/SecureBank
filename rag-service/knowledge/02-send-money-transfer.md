# Send money and transfer overview

## Purpose and limits

The **Send Money** screen is a demo workflow for transferring a positive amount between SecurePay demo accounts. It is not a real payment rail and it does not send funds through a bank, Raast, IBFT, ATM, or payment processor. Use it only as a learning flow in the application. Is guide se bot transfer execute nahi karta, aur kisi account ka balance ya transaction dekh bhi nahi sakta.

The screen presents a **From account**, a recipient account field, an **Amount (PKR)** field, and **Send Now**. Before submission it shows a transfer summary so the user can review the details. The app may display a masked account ending rather than the complete value in the summary. Never ask the assistant to reveal or infer a full account number. A placeholder such as `PK00-XXXX-1234` is synthetic documentation only and should not be treated as a real destination.

## User steps

1. Sign in through the SecurePay web app and open **Send Money** using the app navigation.
2. Check the source account displayed by the application. The app obtains the signed-in user’s account through its authenticated flow; the chatbot does not choose or inspect an account.
3. Enter the intended recipient’s demo account number into the recipient field. Carefully compare what you typed with the intended recipient using the app’s own review screen. Do not paste actual account data into this assistant.
4. Enter an amount greater than zero. A fake example is `Rs 1,000 (example)`. This example is not a quote, actual balance, or instruction to transfer that amount. Confirm the amount is one you intend to submit in the demo.
5. Review the **Transfer Summary**. It is meant to help spot an incorrect recipient or amount before sending. If anything is wrong, stop and edit the form instead of submitting.
6. Choose **Send Now** once and wait while the request is processed. The button indicates a sending state while the request is pending. Avoid double-clicking, refreshing repeatedly, or submitting the same operation from several tabs.
7. Read the result shown by the app. On success, the form clears and the account summary refreshes. If it shows an error, do not assume a transfer happened or did not happen solely from memory; inspect the app’s Transactions page before trying again.

Roman Urdu: pehle recipient aur amount dhyan se review karein. Agar number ya amount ghalat lagay to Send Now na dabayein. Success ya error message ka intezar karein; jaldi mein repeat submit karne se bachne ke liye app ka result aur Transactions page check karein.

## Important transfer rules

**The amount must be positive.** Zero, a negative amount, or a value that cannot be understood as a valid number is not a valid transfer. The screen performs a basic check before submission, and the server also enforces financial rules. A browser check is for usability; it is not a substitute for the server’s validation.

**You cannot transfer to your own account.** The demo rejects a transfer when the destination is the same as the current source account. If the app identifies it as your own account, choose a valid different demo recipient instead. Do not try alternate formatting to bypass this rule.

**Available funds matter.** The page may compare the entered amount with the displayed available balance and show an insufficient-balance message. The authoritative decision is made by the API at processing time. If the balance changed due to another action, a transfer that looked possible earlier may still be rejected. This guide cannot check the balance or recommend an amount.

**Duplicate protection is used.** The app attaches an idempotency value to a transfer request. In plain language, this helps prevent an accidental retry from creating a second committed ledger operation. It does not mean users should click repeatedly or that every network error has a guaranteed visible outcome. Wait for a response and check the app’s own transaction history if the status is unclear.

**Processing is a demo ledger operation.** Although the interface uses banking-style terms, no real-world funds move. A successful result means the simulated application flow completed, not that a bank or recipient has received money.

## Common failure messages

- **Amount must be greater than zero:** enter a positive demo amount and review the field.
- **You cannot transfer to your own account:** the recipient matches the source account. Do not use this flow for a self-transfer.
- **Insufficient balance:** the app’s available amount is not enough at the time of processing. The assistant cannot tell you the amount available.
- **A generic error or failed request:** check your connection and signed-in status, then inspect Transactions before retrying. If the session expired, sign in through the app.
- **Recipient is not accepted:** recheck the destination with the intended recipient through a trusted channel. Do not ask the assistant to discover or validate a real person’s account.

Do not interpret a particular failure as proof that a recipient account exists or belongs to a specific person. This guide cannot confirm account ownership, status, or identity. It should not expose whether another user has an account.

## Safe troubleshooting

First, read the exact on-screen message. Confirm only non-secret form details such as whether a positive amount was entered and whether you accidentally selected the source account as destination. If you were signed out, use the regular login page. If the browser appears stuck, wait for the current request to settle before reloading. Avoid copying request headers, cookies, anti-forgery tokens, or network traces into chat.

If you need help understanding a general rule, you may ask how demo transfers work. Do not include an actual recipient number, amount tied to a real person, transaction reference, balance, name, or email in your question. Ask in general terms, for example, “Why does the demo reject a transfer to my own account?” The assistant can explain the rule but cannot inspect a particular transfer.

## What this assistant may and may not do

It may describe the visible steps, explain why amounts must be positive, or say that self-transfers are rejected. It may explain that duplicate protection reduces repeat-operation risk. It must not initiate a transfer, select a destination, calculate a user’s available funds, verify a payment, identify an account holder, or return a transaction record. If asked for personal activity, it should clearly say that it can only explain procedures and direct the person to the app’s appropriate page.

No advice here should be treated as authorization to move real money. Never send funds outside the demo based on this document. Always use the app’s own screen and review the details there. The knowledge files contain no database rows or account-specific examples; the chatbot must keep that boundary when answering questions too.

## Daily transaction limits

No daily limit is enforced in current version. Per-request checks for particular operations are not a daily aggregate transaction limit. The assistant must not invent a daily amount or imply that a daily cap exists.

This is a demo app. For your own balance/transactions, check Dashboard.
