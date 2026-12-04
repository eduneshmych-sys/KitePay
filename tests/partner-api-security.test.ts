import { describe, expect, test } from "bun:test";
import {
  canonicalizePartnerRequest,
  createOneTimeLinkCode,
  createPartnerCredential,
  isFreshPartnerTimestamp,
  sha256Hex,
  signPartnerRequest,
  verifyPartnerRequestSignature,
} from "../src/lib/partner-api.security";
import {
  partnerCustomerLinkSchema,
  partnerTransferIntentSchema,
} from "../src/lib/partner-api.schemas";
import { isBalancedByCurrency } from "../src/lib/ledger.math";
import { isAllowedWebhookUrl } from "../src/lib/partner-webhooks.server";

describe("KitePay partner API security primitives", () => {
  test("canonicalizes the exact method, path, timestamp, nonce, and body", () => {
    expect(canonicalizePartnerRequest({
      method: "post",
      pathname: "/api/public/v1/transfers",
      timestamp: "1795760000",
      nonce: "00000000-0000-4000-8000-000000000001",
      body: "{\"amount\":10}",
    })).toBe("POST\n/api/public/v1/transfers\n1795760000\n00000000-0000-4000-8000-000000000001\n{\"amount\":10}");
  });

  test("accepts a valid signature and rejects changed or malformed signatures", async () => {
    const canonical = "POST\n/api/public/v1/transfers\n1795760000\nnonce-value-123456\n{}";
    const signature = await signPartnerRequest("test-secret", canonical);
    expect(await verifyPartnerRequestSignature("test-secret", canonical, signature)).toBe(true);
    expect(await verifyPartnerRequestSignature("test-secret", `${canonical}x`, signature)).toBe(false);
    expect(await verifyPartnerRequestSignature("test-secret", canonical, "not-hex")).toBe(false);
  });

  test("rejects stale timestamps outside the five-minute request window", () => {
    expect(isFreshPartnerTimestamp("1795760000", 1795760300)).toBe(true);
    expect(isFreshPartnerTimestamp("1795760000", 1795760301)).toBe(false);
    expect(isFreshPartnerTimestamp("not-a-time", 1795760000)).toBe(false);
  });

  test("credential hashes are stable and one-time codes have 128 bits", async () => {
    expect(await sha256Hex("kitepay")).toBe(await sha256Hex("kitepay"));
    expect(createPartnerCredential("test")).toMatch(/^kp_test_[a-f0-9]{64}$/);
    expect(createOneTimeLinkCode()).toMatch(/^[a-f0-9]{32}$/);
  });

  test("transfer requests reject unsupported currency, excess precision, and extra fields", () => {
    const base = {
      externalCustomerId: "wealthora-user-1",
      direction: "deposit",
      amount: 25.25,
      currency: "KES",
      idempotencyKey: "transfer-2026-001",
    };
    expect(partnerTransferIntentSchema.safeParse(base).success).toBe(true);
    expect(partnerTransferIntentSchema.safeParse({ ...base, currency: "JPY" }).success).toBe(false);
    expect(partnerTransferIntentSchema.safeParse({ ...base, amount: 1.239 }).success).toBe(false);
    expect(partnerTransferIntentSchema.safeParse({ ...base, userId: "another-user" }).success).toBe(false);
  });

  test("link requests require a one-time code and reject caller-supplied identity", () => {
    expect(partnerCustomerLinkSchema.safeParse({
      externalCustomerId: "partner-user-42",
      linkCode: "a".repeat(32),
    }).success).toBe(true);
    expect(partnerCustomerLinkSchema.safeParse({
      externalCustomerId: "partner-user-42",
      linkCode: "a".repeat(32),
      userId: "victim-id",
    }).success).toBe(false);
  });

  test("ledger entries balance independently for each currency", () => {
    expect(isBalancedByCurrency([
      { currency: "USD", side: "debit", amount: 10 },
      { currency: "USD", side: "credit", amount: 10 },
      { currency: "KES", side: "debit", amount: 1_000 },
      { currency: "KES", side: "credit", amount: 1_000 },
    ])).toBe(true);
    expect(isBalancedByCurrency([
      { currency: "USD", side: "debit", amount: 10 },
      { currency: "KES", side: "credit", amount: 10 },
    ])).toBe(false);
    expect(isBalancedByCurrency([
      { currency: "USD", side: "debit", amount: 10 },
      { currency: "USD", side: "credit", amount: 9.99 },
    ])).toBe(false);
  });

  test("webhook destinations must use public HTTPS hosts", () => {
    expect(isAllowedWebhookUrl("https://partner.example.com/events")).toBe(true);
    expect(isAllowedWebhookUrl("http://partner.example.com/events")).toBe(false);
    expect(isAllowedWebhookUrl("https://127.0.0.1/events")).toBe(false);
    expect(isAllowedWebhookUrl("https://localhost/events")).toBe(false);
  });
});