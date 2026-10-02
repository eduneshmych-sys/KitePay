# KitePay functional demo wallet

## What will be built
- Rename the wallet to **KitePay** everywhere and remove every visible Sandbox label.
- Add account creation and sign-in with email/password and Google, including email confirmation, password recovery, and sign-out.
- Store each customer's basic profile: full name, phone number, country, and preferred currency.
- Replace the static dashboard with customer-specific wallet balances and transaction history stored securely in Lovable Cloud.
- Make Send, Receive, Deposit, Withdraw, and Convert open complete forms with validation, review, success, and error states.
- Use demo funds only. Deposit and receive will simulate incoming money; withdrawal and send will validate available balances.
- Use live reference exchange rates for conversion, with a clear fallback message if rates are temporarily unavailable.
- Make Home, Activity, and Profile usable. Keep Cards out of this first release because the selected scope was wallet basics.
- Keep the experience optimized for phones while adapting cleanly to wider web screens.

## Security and money rules
- Every customer can access only their own profile, wallets, and transactions.
- Balance changes will run atomically on the server so partial or client-edited transfers cannot corrupt balances.
- Each new account receives clearly labeled demo starting balances; no real deposits, withdrawals, bank transfers, or M-Pesa processing occur.
- Conversion previews show the fetched rate and final amount before confirmation.

## Technical details
- Add protected app pages for dashboard, activity, profile, and wallet actions, plus public authentication and password-reset pages.
- Add Cloud tables for profiles, wallets, transactions, and exchange-rate cache, with row-level access controls and explicit grants.
- Put all balance-changing operations in authenticated server functions and attach the signed-in session to those calls.
- Fetch rates through a server function from a public market-rate source, cache briefly, and never treat them as settlement guarantees.
- Verify sign-up/sign-in, each wallet action, transaction history, sign-out, password recovery, desktop layout, and phone layout.
