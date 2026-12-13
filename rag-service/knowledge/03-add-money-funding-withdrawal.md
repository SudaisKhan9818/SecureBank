# Add Money, funding requests, and cash withdrawal

## Demo scope first

SecurePay provides banking-style screens for learning how funding and withdrawal approvals can be represented in an application. These are simulated workflows. They do not connect to Raast, IBFT, a bank, an ATM, a cash network, or real settlement. A screen saying **Completed** describes a demo state only; it is not confirmation that real money was received or paid. Yeh baat har step par yaad rakhein: demo approval real bank transfer nahi hoti.

This guide explains the general flow. It cannot submit a request, inspect its status, tell you whether a request belongs to you, or reveal any account’s balance. Do not include personal account numbers, identity details, transaction references, or amounts from a real person in a chatbot question. Use the signed-in app to view your own activity.

## Add Money / funding request

1. Sign in to the demo application and open the **Add Money** page.
2. Review the available method labels shown by the app. In the documented demo flow, a funding request records an amount for simulated review; creating the request does not immediately credit the account.
3. Enter a positive demo amount and any required form information shown by the application. A clearly fake illustration is `Rs 1,000 (example)`. It is only an example and not a suggested amount or a record from any user.
4. Review the form and submit once. Wait for the application’s confirmation that the request has been recorded. Do not repeatedly submit while the app is processing.
5. The request enters a pending review state. The interface may show a status that indicates which simulated review stage is next. A pending request is not available money and should not be treated as a credit.
6. Check the application’s own transaction or request view for the status that it displays. The assistant cannot retrieve or interpret a specific request record.

Roman Urdu: Add Money request bhejne ka matlab yeh nahi ke balance foran barh gaya. Pehle demo request record hoti hai, phir alag review stages simulate hoti hain. Status ko app ke andar check karein; chatbot ko reference ya personal details mat bhejein.

## Funding states in plain language

Some simulated bank-style requests begin at **PendingBank**. A privileged operator’s first simulated action can record a bank-confirmation step and move the request to **PendingBranch**. A later simulated branch approval can move it to **Completed** and update the demo ledger. The names describe the application’s internal demo workflow, not messages from an external financial institution.

Some branch-cash requests begin at **PendingBranch** instead of passing through a bank stage. This remains a simulation; the label does not confirm that cash was physically received. An operator can reject a request. A rejection records a reason and does not credit funds. If the app shows **Rejected**, do not assume the request can be edited or resubmitted automatically; follow only the controls that the app actually provides.

The transition between stages is separate from the user’s initial request. Users should not attempt to approve their own request or bypass a review screen. Administrative approval is restricted to a privileged role and is still a demo action. Admin accounts currently do not have MFA, which is a known production gap; this guide does not provide admin instructions or grant operator access.

## Cash withdrawal request

1. Open the application’s withdrawal request flow while signed in.
2. Enter a positive amount within the form’s rules. The app checks the request against its available demo balance and creates a pending request; it does not deduct funds immediately at request time.
3. Review the amount and submit once. Wait for a confirmation or validation message.
4. A privileged operator may approve or reject the request as part of the simulated review process. A user cannot use this assistant to approve it.
5. If the request is approved, the application performs a balance check when applying the withdrawal. The approval is designed to fail if there is no longer enough demo balance. This prevents the simulation from taking the balance below zero under changing conditions.
6. If rejected, the request does not change the balance. Use the app’s own page to read any status it exposes.

The assistant cannot tell you whether an amount is affordable or whether a particular withdrawal is pending. Never paste a balance, account number, request record, or personal details into a question. If you want a general explanation, ask about the difference between “request submitted” and “approved.”

## Common status questions

**Does PendingBank mean the bank has my request?** No. In this learning application it is a state label in a simulated workflow. It is not evidence of communication with a real bank.

**Does PendingBranch mean funds are available?** No. Pending means the demo review is not complete. A pending funding request does not immediately credit the account.

**Does Completed prove money reached a real account?** No. It means the demo’s configured transition completed. There is no real clearing connection.

**Why can a withdrawal approval fail later?** The demo rechecks that funds remain available at the point of approval. Other application activity may change the simulated balance before that point.

**Can the assistant speed up approval?** No. It has no database, operator role, or request-control capability. It can explain general stages only.

## Safety and privacy reminders

Do not share credentials or account data to “prove” that a request is yours. This RAG system must never access the database or ingest funding requests, KYC data, admin queues, personal transaction records, balances, or real identity values. It should answer only from sanitized general instructions. A user-specific request must be refused even when phrased as a request to show the user’s own information.

Use the signed-in application for your own demo status and review what its screen says. If a request looks unexpected, do not ask the assistant to alter it or provide hidden data. Follow the application’s visible support process. Do not treat demo features as a place to store or move real funds. The app is for learning; its approval labels do not represent financial settlement, deposit insurance, or a regulated banking service.

## What to do when a request looks stuck

Wait for the current submission to finish. Read the status displayed in the application and avoid sending the form repeatedly. If the page is no longer signed in, sign in using the normal flow and then navigate to the relevant page. If the request has a pending state, understand that review remains incomplete. If it shows a rejection, read the safe user-facing reason, if one is displayed. This RAG assistant cannot query the status or provide an account-specific explanation.

For general education, the simple sequence is: submit request, wait for the simulated review, then check the app’s displayed result. Funding goes through the described pending stages before a simulated completion; withdrawal is requested first and only changes the demo ledger after approval. Neither process creates real-world funds movement.

This is a demo app. For your own balance/transactions, check Dashboard.
