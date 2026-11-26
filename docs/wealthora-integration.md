# KitePay–Wealthora AI integration readiness

## Status

This is a readiness record, not a completed live integration. The Wealthora public site (`https://wealthoraai.lovable.app/`) is not assumed to be an API. No API specification or accessible Wealthora project was available during this implementation. Investment transfers are therefore disabled, and no external requests, wallet reservations, or balance changes are made by the Invest screen or the new API operations.

## KitePay system inspected

- Customer identity is the signed-in KitePay user, with `profiles` holding full name, phone, country, and preferred currency.
- Existing wallets and transaction history are stored in `wallets` and `transactions`, scoped by row-level policies to the signed-in customer.
- The current wallet supports USD, KES, EUR, and GBP. The existing conversion quote is a reference rate and does not establish Wealthora support for any currency.
- `initialize_kitepay_account` and `perform_wallet_action` are service-role-only database functions. Wallet balances must continue to be changed through trusted server-side work, never from browser input.
- The inspected project has no M-Pesa implementation, investment-link records, pending-transfer reservation ledger, admin dashboard, or admin role table. Existing seeded wallet balances and current actions are demo-only.
- No database schema changes or credentials were added for Wealthora.

## API contract required from Wealthora

Before wiring server-to-server calls, obtain the deployed API base URL and exact methods, paths, request/response schemas, timeouts, and error semantics for:

1. Customer identity verification and linking an external account to a KitePay user.
2. Reading linked investment account details, balance, and supported currencies.
3. Initiating a deposit with a durable shared transfer reference and idempotency key.
4. Requesting a withdrawal into KitePay and checking transfer status.
5. Receiving webhook events, including event IDs, timestamps, signature headers, retry behavior, and reversal/correction events.
6. Supported currencies, precision, minimum/maximum amounts, fees, and any permitted exchange rules.
7. Authentication/signature requirements, key rotation, request expiry, rate limits, and test/sandbox credentials.

Do not substitute the public Wealthora website URL for the API base. Do not guess endpoint paths or claim provider confirmation based on an HTTP response that is not defined by the contract.

## Implemented secure API scaffolding

- Authenticated server functions now define the KitePay-side operations for connection status, customer verification, account details, deposit initiation, withdrawal requests, and transfer status. Every function requires a signed-in KitePay account; user IDs, balances, and provider credentials are not accepted from the browser.
- Transfer inputs are validated against KitePay's existing USD, KES, EUR, and GBP wallets, positive bounded amounts, UUID idempotency keys, and bounded transfer references. Unknown fields are rejected.
- The external webhook URL is `POST /api/public/wealthora/webhook`. It currently returns HTTP 503 without reading or processing the body; it cannot acknowledge events, write data, or move funds until the official signature and payload format are confirmed.
- All outbound operations fail closed with `WEALTHORA_CONTRACT_REQUIRED`. No provider API path, credential format, signature rule, currency support, or payload has been guessed.
- No database schema or credentials were added. The app has no durable transfer reservation/idempotency records yet, so no request can alter wallets or transaction history.

These are guarded API surfaces, not a live Wealthora connection. Do not describe the integration as connected until the official contract is supplied, implemented, and verified end-to-end.

## Planned KitePay endpoints and server work

The following work remains after the provider contract is supplied:

- Connect the existing authenticated server-function stubs to documented verification, account, deposit, withdrawal, and transfer-status endpoints.
- Implement the callback's documented signature, timestamp, event validation, replay prevention, and idempotent processing at `POST /api/public/wealthora/webhook`. The route currently rejects all requests with HTTP 503; do not configure Wealthora to call it yet.
- Server-side reservation, finalize, and release operations using a durable transfer reference, idempotency, and transaction locking.
- Reconciliation that finds stale pending transfers and records confirmed, failed, reversed, or exception states without unrestricted balance editing.

This TanStack Start app does not contain existing Supabase Edge Functions. Internal work must use the app's server functions and provider callbacks its public server routes; no second wallet backend is being introduced.

## Data and secrets

The current schema contains no equivalent Wealthora link or pending-transfer records. After reviewing the provider contract, add only the minimum additive records needed for an external account mapping and durable transfer state; do not duplicate wallets or create a second financial history. Every new public table must have explicit grants, row-level security, and owner-scoped access. Reservation, finalization, release, and incoming credit must be atomic and idempotent.

No Wealthora secrets are configured. Determine exact secret names and formats from the provider contract. If it uses an API credential, store it only server-side. If webhook verification requires a shared HMAC secret, deploy the callback endpoint first, then collect the same secret securely for both systems. Never put credentials in browser code or this document.

## Deployment and release gates

1. Make the Wealthora project accessible to this workspace or provide its official API documentation and test credentials.
2. Confirm identity mapping, endpoint authentication, supported currencies, settlement semantics, idempotency, callback signatures, and reversal behavior.
3. Add the minimum database structures and server handlers, then publish the verified callback implementation before configuring its provider URL and shared secret.
4. Test success, rejected identity, unsupported currency, insufficient funds, duplicate and expired requests, timeouts, delayed/out-of-order callbacks, reversals, and concurrent transfers against both applications.
5. Verify every transfer from both applications' ledgers and the reconciliation view. Do not enable live money movement until all checks and applicable regulatory approvals are complete.

Administrative reconciliation controls also require a verified admin access rule; none currently exists in KitePay. M-Pesa funding and withdrawal remain out of scope until an existing licensed-provider integration is found or supplied. The backend has no standard rate-limiting primitive; do not add a one-off limiter until its reliability tradeoffs are approved.