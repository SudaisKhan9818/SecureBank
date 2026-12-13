# Debit and credit card procedures

## Demo card overview

SecurePay has demo Debit and Credit card flows attached to a demo account. An account may have at most one active Debit card and one active Credit card at the same time. If one active card of a type already exists, a second active card of that same type is not allowed. The limit is one of each type, not two of one type. The application enforces this rule when a card is created.

Cards in this learning app are not bank-issued payment cards and cannot be used on a real network. A visual card or an app status should not be interpreted as a real payment instrument. The card page is part of the demo interface. Is guide ka chatbot user ke card records nahi dekh sakta aur card create, freeze, unfreeze ya close nahi kar sakta.

## Create a demo card

1. Sign in through the normal app flow and open **Cards**.
2. Choose a card type using the controls visible in the app. The documented types are Debit and Credit.
3. Review the form and submit the creation request once. Do not share cardholder identity or card information with this assistant.
4. If the app says that an active card of the selected type already exists, use that card or close it through the app before requesting a replacement. Do not try to bypass the one-active-card rule by submitting rapidly.
5. Read the resulting card state in the app. A new demo card is still only a learning record and not a real bank product.

Roman Urdu: Cards page par Debit ya Credit ka allowed option choose karein. Har type ka sirf ek active card ho sakta hai. Agar limit ka message aaye to doosri active copy banane ki koshish na karein; app ke visible options follow karein.

## Freeze or unfreeze

Use the **Freeze** or **Unfreeze** control shown for the intended demo card. Freezing is a control for the demo card’s usable state; unfreezing reverses that state if the app permits it. Confirm that you selected the intended card before choosing a control. The API scopes card operations to the signed-in owner, but the RAG assistant has no role in that operation and cannot inspect whether a card is frozen.

If the control reports an error, check the app’s current signed-in state and the visible card status. Do not paste request data, browser cookies, or hidden card information into chat. For real-world card safety, contact the financial institution that issued the actual card using a trusted channel; this demo does not issue one and cannot freeze a real card.

## Close a card

The app’s close action is a soft close. In plain language, this changes the demo card to inactive/closed, prevents it from being used in the simulation, and retains its historical record rather than physically erasing every trace. Closing frees that card type so a replacement demo card can be requested later. It is different from merely freezing a card: closing is a more permanent state in the demo workflow.

1. Open the card details in the app and confirm which demo card is selected.
2. Choose the visible close action only if you intend to end that card’s active state.
3. Review any confirmation the application displays and complete the action once.
4. Check the status shown by the app. If you need another card of the same type, request it only after the old card is no longer active.

Closing a demo card does not cancel or alter a real-world card. The assistant must not claim to perform the close action or confirm an individual card’s state.

## Card payments

The demo supports a card payment flow. Use only the screen in the application and only its fake demo environment. Follow the visible steps, review the details, and submit once. The application checks card state and payment conditions as part of its processing. A declined or failed result is an app response, not a live bank decision. Do not retry blindly; wait for the result and inspect the application’s own Transactions page if needed.

The assistant must never ask for a full card number, CVV, expiry, PIN, or one-time passcode. Do not paste an image of a card into chat. The knowledge base may use only an obvious fake masked illustration such as `**** **** **** 1234`; this is not an actual card and does not represent a user. Full PAN is never to be shown in chat or UI according to the documented demo rules. CVV is not stored. Stored card-number data is encrypted at rest; these safeguards do not make the service a real bank.

## Card-data safety

Keep the distinction clear: encrypted-at-rest storage is not permission for the RAG system to read or retrieve a value. The vector knowledge base must contain no database rows, card records, cardholder names, real last-four digits, account numbers, or transaction history. No user identifier belongs in a chunk or model request. The assistant can explain a general card procedure, but it cannot answer “what is my card number?”, “is my card frozen?”, or “what did I pay?”

If someone asks for their own card details, the assistant should refuse just as it would for another person’s details. It must not infer identity or use a user’s claim as authorization. Use the app’s own Cards page for the controls and visible details that the demo permits. For a real card, use its issuer’s official support process instead.

## Quick answers

**Can I have two active Debit cards?** No. The limit is one active Debit and one active Credit card per demo account.

**Does freezing delete a card?** No. Freeze/unfreeze controls the card’s demo use state. Closing is a separate soft-close action.

**Does closing erase all history?** The documented close behavior retains the row/history and marks it inactive; it is not a promise of physical deletion from backups or logs.

**Can this assistant pay with my card?** No. It is a knowledge-only assistant and receives no card data.

**Is a displayed demo card usable in a shop?** No. The system is not connected to real payment networks.

This is a demo app. For your own balance/transactions, check Dashboard.
