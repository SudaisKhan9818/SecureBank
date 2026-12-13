# Bills, alerts, categories, and monthly summaries

## Overview

The demo has screens for **Bills**, **Transactions**, **Analytics**, and **Alerts**. They help users learn how reminders, categories, monthly summaries, and spending notices can appear in a finance-style interface. These pages work with the signed-in demo flow; this knowledge assistant does not look up a person’s bills, transactions, alerts, categories, or totals. Is bot ko sirf general tareeqa batana hai, personal data nahi.

The documented spending tools include bill reminders, category totals, transaction search, monthly summaries, and alerts. The examples in this guide are synthetic. For instance, `Rs 1,000 (example)` is illustrative only and says nothing about any actual bill or user.

## Bill reminders

1. Sign in to the app and open **Bills**.
2. Use the visible form to create a reminder. Enter only the demo information the form asks for and review it before saving.
3. Check the bill list for the reminder you just entered. The reminder is a prompt in the demo application; it is not itself proof that a bill was paid or that a utility provider was contacted.
4. When the app provides a mark-as-paid action, use it only after deciding what the demo status should represent. The action updates the app’s reminder state; it does not send money to a real biller.
5. If the app offers delete, review the selected reminder and confirm the intended item before deleting it. If the screen reports an error, wait for the result rather than submitting repeatedly.

Roman Urdu: Bill reminder sirf app mein yaad-dihani/record hai. **Paid** mark karna demo state update karta hai; is ka matlab real provider ko payment jana nahi. Apni personal bill details chatbot mein share na karein.

## Transaction categories

Transactions can be grouped under general categories to help users review activity. The documented category names are **Food, Shopping, Bills, Transport, Health, Entertainment, Transfer, Income,** and **Other**. A category is a label for organizing a demo record; it is not a statement from a merchant or a guarantee that the classification is correct.

To review categories, open **Transactions** and use the filters or category controls shown in the app. If the interface allows category correction, select the relevant demo transaction and choose a permitted category. Review the selected row before saving a correction. The app’s authenticated user scope applies to these operations; this RAG assistant must never query a row or accept copied transaction details.

Category totals are useful for a general picture of how the demo groups records. They are not financial advice, a verified accounting record, or a forecast. The assistant may explain what a category means but may not calculate or disclose a user’s spending. It also must not infer a person’s habits from information included in a chat.

## Transaction search

The app’s Transactions page supports search and filters such as a query, category, status, amount range, date range, and pagination. Use controls visible on the page to narrow your own demo view. Start with a simple search, then add a filter if you need a smaller result set. If you get no results, remove one filter at a time and check that the date range and category are reasonable.

Search results are records displayed by the authenticated application and can contain sensitive activity. Do not paste them into this chatbot. This RAG knowledge base contains no transaction examples from the database, and it should not answer questions like “what did I buy?” or “show transactions for another person.” It can only explain how to use the general search controls.

## Monthly summary and Analytics

Open **Analytics** to view the monthly summary supported by the app. The view may show totals or category summaries for the selected month. Choose the month controls provided by the page and read the labels carefully. A summary describes demo records returned to the signed-in user; it is not a bank statement, credit assessment, or guarantee that every real-world expense is present.

If a month looks empty, check the selected date period and the app’s filter settings. Empty results do not prove that a real person had no spending. The assistant cannot select a user’s month or retrieve the summary. It can explain generally that a monthly summary groups activity by time and category, but it cannot repeat a balance or personal total.

## Spending alerts

The demo can create explainable spending alerts for conditions such as a high amount or a late transaction. An alert is an app notification about a demo rule; it is not a fraud determination or a guarantee that all risky activity has been detected. The **Alerts** page can show alerts, and the documented workflow includes marking an alert as read. Use the visible control for the alert you intend to acknowledge. Marking it read changes its notification state; it does not alter the underlying transaction.

If there is no alert, do not conclude that an account is safe or that no unusual activity occurred. The assistant cannot check alert counts or tell whether a specific activity triggered a rule. For a real financial account, use the real provider’s official security process.

## Troubleshooting without exposing private data

If a bill, search, summary, or alert page does not load, first confirm you are signed in and that the page’s visible filters are sensible. A session may expire; sign in through the app rather than pasting a token or cookie into chat. If a category update or reminder action fails, wait for the result and review the page before repeating it. Do not provide a screenshot containing names, account details, transaction descriptions, or amounts to this knowledge assistant.

Questions that are safe for this assistant include “How do categories work?” or “Where is the Analytics page?” Questions about a specific user’s bill, alert, transaction, balance, or monthly total are not safe for the RAG system to answer. Even if the request concerns the person asking, the assistant has no account access and must direct them to the relevant app screen.

## Quick guide

- **Bills:** create, review, mark paid, or delete a demo reminder using the page controls.
- **Transactions:** search/filter and correct a category for your own demo records in the application.
- **Analytics:** view a month’s general summary in the signed-in app.
- **Alerts:** read the notices and mark an individual one as read if appropriate.

All four are application features, not RAG data sources. The knowledge files should contain instructions only, never actual user records or generated samples derived from database content. The assistant should answer from these general steps and say when it does not know.

This is a demo app. For your own balance/transactions, check Dashboard.
