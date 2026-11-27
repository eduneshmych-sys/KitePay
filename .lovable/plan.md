# KitePay private API and backend foundation

## Goal
Strengthen the existing KitePay backend for customer wallets and approved partners, while preserving the current app and keeping unverified Wealthora money movement disabled.

## Build
- Keep Lovable Cloud authentication, current wallet/profile/transaction records, RLS, and the existing TanStack Start architecture. Use authenticated server functions for app-only work and signed `/api/public/*` handlers for external partner requests; this project has no Supabase Edge Functions, so do not introduce a second backend.
- Add only the necessary database structures for a balanced ledger, pending/available wallet state, partner accounts and hashed credentials, scopes, customer account links, idempotency, request/audit records, and webhook registrations/delivery attempts. Apply explicit grants, RLS, uniqueness, and atomic database operations.
- Add versioned partner API routes for documented, implemented operations only. Require active partner credentials, least-privilege scopes, bounded request sizes, timestamped HMAC authentication, replay/idempotency checks, and database-backed rate limiting. Keep sensitive responses private and no-store.
- Add role-protected partner and operations management. Do not grant an administrator role until the user identifies the authorized KitePay account; do not expose partner secrets to ordinary users.
- Preserve existing customer pages. Do not claim deposits, withdrawals, M-Pesa, Wealthora calls, or settlement are live: payment-provider implementation is absent, and Wealthora’s official API contract is still unavailable. Keep external transfers fail-closed; add no fake settlement.
- Produce an OpenAPI 3.x file and developer guide from the routes actually implemented, then generate and inspect the requested Version 1.0 PDF. Label routes as not production-tested where appropriate.

## Verification
- Add focused tests for API validation, partner authentication/scope failures, idempotency/replay rules, currency isolation, and balanced ledger rules; run them and inspect the latest build/runtime signals.
- Verify the app’s existing signed-in wallet flow remains intact. Do not describe the external integration as verified without both systems and real provider-confirmed end-to-end tests.

## Technical details
- New public tables require grants before RLS/policies in the same migration. Use worker-compatible Web Crypto and database-backed state; no in-memory rate limits or Node-only packages.
- Existing wallet balances and transactions are demo-only. Preserve them as such; do not convert them into real funds or silently seed production partner credentials.
- The user has identified the intended initial administrator; verify that KitePay account exists before granting the role. Wealthora-specific endpoint wiring, signing rules, currencies, callbacks, and settlement remain blocked on its official API contract and test credentials.
