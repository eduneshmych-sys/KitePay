# KitePay–Wealthora AI integration

## Current system and limits
- Reuse KitePay sign-in, customer profiles, wallets, transaction history, and the existing four wallet currencies: USD, KES, EUR, and GBP.
- Keep wallet balance changes in trusted server-side operations; never accept balance changes from the browser.
- The inspected app has no M-Pesa integration, admin dashboard, or deployed payment functions to preserve. Its existing wallet actions and starting balances are demo-only.
- Wealthora’s public website is not an API endpoint. Its server API base, authentication/signature rules, supported currencies, webhook payloads, and idempotency contract are not available yet.
- Live money movement remains disabled until Wealthora’s contract is supplied, both applications are configured, security/reconciliation checks pass, and real end-to-end tests succeed.

## What will be built once the contract is available
- Add a focused INVEST entry and Wealthora account/status/transfer screens that match KitePay’s existing design.
- Reuse KitePay identity and wallet records; create only the minimum durable linking and transfer-state records after checking for an equivalent table.
- Implement authenticated account verification, balance/status reads, deposit initiation, withdrawal callbacks, replay protection, idempotency, auditability, reservation/finalization/release, and failure reconciliation.
- Credit or debit only through trusted wallet-ledger operations. Show success only after Wealthora confirms; keep pending, failed, reversed, and reconciliation-exception states visible.
- Add an integration operations view only after a secure administrator access rule is established. No admin dashboard or role model currently exists.
- Document required endpoint settings, secrets, schema additions, deployment, and release gates. Do not add or claim M-Pesa functionality without its licensed provider integration.

## Technical approach
- Use KitePay’s existing TanStack server functions for internal authenticated work and a protected `/api/public/*` server route for signed Wealthora callbacks; this app has no Supabase Edge Functions, and its runtime uses these server boundaries.
- Keep Wealthora credentials server-side. Verify request signatures over the exact raw body, enforce timestamp/replay windows, validate input, and persist idempotency and transfer state before acknowledging callbacks.
- Use additive database changes with explicit grants and row-level policies. Reuse the existing ledger and profile; do not create duplicate wallets or financial history.
- Do not silently convert currencies. Reject unsupported pairs until Wealthora’s supported-currency contract and any conversion/fee rules are known.

## Blockers before implementation
- Wealthora is not currently accessible in this workspace, despite the access selection. Share the project into this workspace or provide its API documentation, including deployed endpoint URLs, authentication/signing, identity mapping, supported currencies, response/transfer states, webhook format, and idempotency behavior.
- A designated administrator identity/access rule before building administrative reconciliation controls.
