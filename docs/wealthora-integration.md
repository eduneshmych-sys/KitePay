# KitePay–Wealthora AI integration readiness

## Status

This is a readiness record, not a completed live integration. The Wealthora public site (`https://wealthoraai.lovable.app/`) is not assumed to be an API. No API specification or accessible Wealthora project was available during this implementation. Investment transfers are therefore disabled; there are no outbound Wealthora requests, wallet reservations, or balance changes from the Invest screen or partner transfer-intent API.

## KitePay system inspected

- Customer identity is the signed-in KitePay user, with `profiles` holding full name, phone, country, and preferred currency.
- Existing wallets and transaction history are stored in `wallets` and `transactions`, scoped by row-level policies to the signed-in customer.
- The current wallet supports USD, KES, EUR, and GBP. The existing conversion quote is a reference rate and does not establish Wealthora support for any currency.
- `initialize_kitepay_account` and `perform_wallet_action` are service-role-only database functions. Wallet balances must continue to be changed through trusted server-side work, never from browser input.
- The inspected project has no M-Pesa implementation. Existing seeded wallet balances and current actions are demo-only.
- Additive structures now provide a balanced append-only ledger for new wallet operations, partner records, hashed test credentials, explicit one-time customer linking, transfer-intent idempotency, API audit records, and encrypted webhook secret storage.
- A protected administrator role and Partner operations page exist. The initial administrator role was assigned to the account the user authorized.
- Partner API calls remain disabled until a database-backed rate-limit approach is approved. No partner credential or external Wealthora key was seeded.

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

## Implemented KitePay private API foundation

- Version 1 partner routes are described in `docs/openapi-kitepay-private-api.yaml`; developer documentation is in `docs/kitepay-private-api.md`.
- Partner credentials are generated as test credentials, shown once, and stored as SHA-256 hashes. Requests require HMAC-SHA256 signatures, a five-minute timestamp window, one-use UUID nonces, active partner status, and a matching scope.
- Partner customers are linked only through a one-time code bound to the signed-in KitePay user. Wallet and history reads are limited to the linked customer.
- `POST /api/public/v1/transfers` only stores an idempotent request with status `awaiting_provider_contract`. It does not reserve funds, change balances, call Wealthora, or represent a settled payment.
- All partner operations currently return HTTP 503 after authentication because request-limit protection is awaiting approval. The health path reports the paused status.
- The external callback `POST /api/public/wealthora/webhook` still returns HTTP 503 without reading or processing a body until Wealthora's signature and payload contract are confirmed.
- New wallet mutations through KitePay's existing trusted operation create balanced ledger entries. Existing opening wallet amounts are labeled demo-only; older legacy transactions were not reconstructed as ledger entries.
- Admin-managed outgoing webhook destinations use encrypted-at-rest signing secrets, HMAC signatures, delivery history, and manual retries. No inbound Wealthora webhook is acknowledged.

These are API and ledger foundations, not a live Wealthora connection. Do not describe the integration as connected until the official contract is supplied, implemented, and verified end-to-end.

## Remaining work

- Approve and implement durable per-partner request limiting before enabling public partner routes.
- Obtain Wealthora's deployed API base, exact methods, schemas, signing rules, test credentials, currencies, idempotency contract, webhook format, settlement semantics, and reversal behavior.
- Add verified reservation, finalize, release, reversal, and reconciliation operations only after that contract is known.
- Run real end-to-end tests against both platforms, including retries, duplicate requests, concurrency, failures, reversals, and independently reconciled ledgers.

This TanStack Start app does not contain existing Supabase Edge Functions. Internal work must use the app's server functions and provider callbacks its public server routes; no second wallet backend is being introduced.

## Data and secrets

The additive partner and ledger tables have explicit grants and row-level security. Customer rows remain owner-scoped; partner, ledger, audit, and webhook records are server-role only. Do not add duplicate wallets or a second posted financial history.

The project-only `PARTNER_WEBHOOK_ENCRYPTION_KEY` was generated and stored in Lovable Cloud Secrets. No Wealthora API credential or shared callback secret has been configured. Determine provider-issued secret names and formats from the official contract; never put credentials in browser code or this document.

## Deployment and release gates

1. Approve an appropriate request-limit design and enable partner traffic only after it is implemented.
2. Make Wealthora accessible to this workspace or provide its official API documentation and test credentials.
3. Confirm identity mapping, endpoint authentication, supported currencies, settlement semantics, idempotency, callback signatures, and reversal behavior.
4. Implement the contract and publish the verified callback before configuring Wealthora.
5. Test success, rejected identity, unsupported currency, insufficient funds, duplicate and expired requests, timeouts, delayed/out-of-order callbacks, reversals, and concurrent transfers against both applications.
6. Verify every transfer from both applications' ledgers and the reconciliation view. Do not enable live money movement until all checks and applicable regulatory approvals are complete.

M-Pesa funding and withdrawal remain out of scope until a licensed provider connection is supplied. The new partner API is intentionally disabled while request limiting awaits explicit approval.