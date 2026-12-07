# KITEPAY PRIVATE API — DEVELOPER DOCUMENTATION

**Version 1.0**  
**OpenAPI:** 3.1.0  
**Status:** Implemented contracts; partner access is currently disabled and no live-money flow is production-tested.

## 1. Introduction

KitePay's Private API is a versioned, server-to-server partner interface. The first intended partner is Wealthora AI. It reuses KitePay's existing customer profiles, currency wallets, and transaction history; it does not create duplicate wallet accounts or a second posted financial ledger.

The published OpenAPI file is [`openapi-kitepay-private-api.yaml`](./openapi-kitepay-private-api.yaml). Only paths implemented in the app are included. Partner operations currently return `503 RATE_LIMITING_REVIEW_REQUIRED` after authentication because a database-backed request limit has not been approved. The public health route reports this disabled state. Do not send production traffic or rely on these routes for settlement.

The app's internal authenticated work uses TanStack Start server functions. Public partner HTTP calls use signed server routes. This project has no Supabase Edge Functions, and no separate application or backend was added.

## 2. Environments

| Environment | Base URL | Use |
|---|---|---|
| Preview / test | `https://id-preview--876219dd-e719-49c6-b8e0-31b406463c4b.lovable.app/api/public/v1` | Preview testing only; partner operations are disabled. |
| Published | `https://kitepay.lovable.app/api/public/v1` | Published host; not production-tested for partner traffic. |

The Wealthora website URL is not treated as an API base. Wealthora's actual API base, methods, schemas, authentication, and callback contract remain unconfirmed.

## 3. Partner onboarding and credentials

1. A KitePay administrator registers a partner in the protected **Partner operations** page (`/admin/partners`). New partners start pending.
2. The administrator approves the partner and issues a **test** credential with only the required scopes.
3. KitePay displays the raw credential once. The database stores only its SHA-256 hash; revoke or replace it from the admin page if it is lost.
4. The partner must keep the key private and sign each request as described below.

Credentials use the `kp_test_` prefix. There is no live credential issuance in the current admin interface. The requested administrator account has the protected `admin` role. Ordinary users cannot read partner credentials, audit records, webhook secrets, or operations data.

### Scopes

| Scope | Allows |
|---|---|
| `identity:link` | Consume a one-time customer-issued link code. |
| `wallets:read` | Read balances for an explicitly linked customer. |
| `transactions:read` | Read that linked customer's wallet transaction history. |
| `transfers:request` | Store an idempotent transfer request; it does not reserve or move funds. |
| `transfers:read` | Read a request belonging to the authenticated partner. |
| `webhooks:manage` | Reserved for partner webhook operations; no public management route is exposed in v1. |

## 4. Request authentication

Every non-health request requires these headers:

| Header | Value |
|---|---|
| `X-KitePay-Key` | The issued `kp_test_…` credential. |
| `X-KitePay-Timestamp` | Unix time in seconds; no more than five minutes from KitePay time. |
| `X-KitePay-Nonce` | A fresh UUID for this request. A nonce can be used once per credential. |
| `X-KitePay-Signature` | Lowercase hex HMAC-SHA256 signature. |

The HMAC key is the full API credential. The exact canonical message is:

```text
UPPERCASE_METHOD\nPATH_AND_QUERY\nTIMESTAMP\nNONCE\nRAW_UTF8_BODY
```

Sign those exact UTF-8 bytes with HMAC-SHA256 and send the 32-byte result as 64 lowercase hexadecimal characters. For GET requests, the raw body is empty. Query parameters are included in the signed path in their original order. Do not normalize JSON or change whitespace after signing.

Requests are limited to 32 KiB and must contain valid UTF-8. Sensitive responses use `Cache-Control: no-store`; authenticated responses include `X-Request-Id`. The audit log records request metadata and a body hash, not the raw body or credentials.

### Request example

This example shows the required headers without supplying or inventing a credential:

```text
POST /api/public/v1/transfers
X-KitePay-Key: $KITEPAY_TEST_KEY
X-KitePay-Timestamp: $UNIX_SECONDS
X-KitePay-Nonce: $FRESH_UUID
X-KitePay-Signature: $HMAC_SHA256_HEX
Content-Type: application/json
```

## 5. Implemented endpoint reference

### `GET /health`

Public, non-sensitive readiness response. It returns `status`, `apiVersion`, `partnerOperationsEnabled`, `blockedReason`, and a message. At present, `partnerOperationsEnabled` is `false` and the reason is `RATE_LIMITING_REVIEW_REQUIRED`.

### `POST /customers/link`

Requires `identity:link`. Body: `{ "externalCustomerId": "…", "linkCode": "…" }`. The link code is a one-time, short-lived value created for the currently signed-in KitePay customer. KitePay never treats an external platform user ID as a KitePay ID. Success returns only the external customer ID and `linked: true`; it does not expose a KitePay user ID or profile fields.

### `GET /customers/{externalCustomerId}/wallets`

Requires `wallets:read`. Reads only an active link owned by the authenticated partner. The response includes wallet ID, currency, available balance, pending balance, and wallet status for USD, KES, EUR, and GBP wallets that exist for that customer. Existing balances remain demo-only.

### `GET /customers/{externalCustomerId}/transactions`

Requires `transactions:read`. Optional query parameters: `currency` (`USD`, `KES`, `EUR`, `GBP`), `limit` (1–100, default 25), and `offset` (0–100000, default 0). The response contains transaction reference, kind, source/destination amounts and currencies, status, timestamp, and pagination totals. Results are scoped through the partner's explicit customer link.

### `POST /transfers`

Requires `transfers:request`. Body fields: `externalCustomerId`, `direction` (`deposit` or `withdrawal`), positive `amount` (at most two decimal places), `currency`, and partner-chosen `idempotencyKey` (8–128 permitted characters).

This route only writes a durable request with status `awaiting_provider_contract`. It does **not** reserve funds, change a wallet, call Wealthora, or report settlement. A matching idempotency key and payload returns the same reference; reusing the key for a different payload returns `409 IDEMPOTENCY_CONFLICT`. This request record is not a posted transaction or ledger entry.

### `GET /transfers/{reference}`

Requires `transfers:read`. Returns a transfer request only if it belongs to the authenticated partner. Its status remains non-settled until a separately verified provider contract and settlement handler exist.

## 6. Common errors

Error responses have the shape `{ "error": { "code": "…", "message": "…" }, "requestId": "…" }`.

| HTTP | Example codes | Meaning |
|---|---|---|
| 400 | `INVALID_REQUEST`, `INVALID_CUSTOMER`, `INVALID_REFERENCE` | Input failed validation. |
| 401 | `INVALID_AUTHENTICATION` | Credential, timestamp, nonce format, or signature is invalid. |
| 403 | `INSUFFICIENT_SCOPE`, `PARTNER_NOT_ACTIVE` | Partner is not approved or the credential lacks a scope. |
| 404 | `CUSTOMER_NOT_LINKED`, `TRANSFER_NOT_FOUND` | Resource is absent or not visible to this partner. |
| 409 | `REPLAY_DETECTED`, `IDEMPOTENCY_CONFLICT` | Reused nonce or conflicting idempotency key. |
| 413 | `REQUEST_TOO_LARGE` | Body exceeded 32 KiB. |
| 422 | `UNSUPPORTED_WALLET_CURRENCY` | No active wallet exists for the requested currency. |
| 503 | `RATE_LIMITING_REVIEW_REQUIRED`, `AUDIT_UNAVAILABLE` | Partner access is paused or a required safety record could not be saved. |

## 7. Transaction lifecycle and idempotency

The only partner transfer state created by v1 is `awaiting_provider_contract`. It means KitePay stored an intent, not that a payment was initiated, funds were reserved, or an account was credited. No transfer success, reversal, or external settlement endpoint is currently published.

The database enforces a unique `(partner_id, idempotency_key)` pair. The ledger contains balanced debit/credit entries for new KitePay wallet operations through the existing trusted server operation; entries are immutable. Existing wallet values and history are demo-only, and prior legacy transactions were not reconstructed as ledger entries. A complete production audit, reversals, pending-fund reservation, and settlement process still require implementation and verification.

## 8. Webhooks

Administrators can register HTTPS destinations, rotate webhook secrets, activate/suspend destinations, and manually process due deliveries from Partner operations. Secrets are encrypted in the database with the project-only `PARTNER_WEBHOOK_ENCRYPTION_KEY`, generated and stored through Lovable Cloud Secrets. The shared signing secret is displayed only when first created or rotated.

Delivered payloads use `X-KitePay-Event-Id`, `X-KitePay-Timestamp`, and `X-KitePay-Signature: sha256=<hex>`. The signature is HMAC-SHA256 of `TIMESTAMP + "." + RAW_BODY`. Receivers should compare signatures in constant time, reject stale timestamps, and deduplicate by event ID. Deliveries use manual admin retries with exponential backoff and are marked dead after eight attempts. There is no automatic scheduled delivery worker yet.

The existing inbound Wealthora callback `POST /api/public/wealthora/webhook` remains disabled with HTTP 503 until Wealthora supplies its official signature and payload contract. It is not part of the v1 OpenAPI specification.

## 9. Security and data handling

- Every public partner operation validates the signature, credential status, partner status, scope, timestamp, and one-use nonce before data access.
- Row-level security is enabled on customer, ledger, partner, audit, and webhook tables. Customers can read only their own wallet/history/profile data; partner and ledger tables are server-role only.
- Wallet mutations remain behind trusted server/database operations. Browser and partner API inputs cannot set wallet balances.
- Currency values are isolated; the partner API never silently converts between currencies.
- The ledger validates debit/credit equality by currency at commit and forbids entry edits; reversals require new entries, not rewriting history.
- No card PIN, CVV, raw card credential, service-role key, or Wealthora credential is stored in browser code.
- The project has no M-Pesa or bank payment-provider implementation. Deposits and withdrawals shown in the existing wallet are demo-only operations, not payment settlement.

## 10. Configuration and deployment

Required project secret added for webhook encryption: `PARTNER_WEBHOOK_ENCRYPTION_KEY` (generated internally; never copy it into source code). Partner API credentials are generated and hashed by the app. No Wealthora API key or callback secret has been supplied or configured.

Schema migrations are applied to the existing Lovable Cloud database. Publish the app to deploy the server routes and UI; generated partner credentials should be created separately in the protected admin page. Do not activate production traffic until request limiting is approved, official provider contracts and credentials are available, and end-to-end reconciliation is verified.

## 11. Verification status and outstanding work

**Implemented, not production-tested:** additive partner/ledger schema, balanced ledger trigger and immutable entries, authenticated admin role controls, partner registration and hashed test credentials, timestamped HMAC request verification, replay nonce protection, audit records, account-link code storage, transfer-intent idempotency, encrypted webhook secret rotation, signed manual webhook delivery/retries, and the six HTTP paths in the OpenAPI file.

**Outstanding:** request limiting is disabled pending approval of a database-backed tradeoff; Wealthora's real API contract and test credentials are unavailable; the inbound Wealthora webhook remains fail-closed; partner transfer intents do not reserve or move money; no M-Pesa/bank integration exists; concurrent transaction, provider-failure, reversal, and two-system end-to-end tests have not run; regulatory approval has not been verified. This is backend scaffolding and a partner-facing contract, not a live payment integration.