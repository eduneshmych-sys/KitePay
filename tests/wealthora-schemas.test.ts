import { describe, expect, test } from "bun:test";
import {
  wealthoraTransferIntentSchema,
  wealthoraTransferStatusSchema,
} from "../src/lib/wealthora.schemas";

const validIntent = {
  amount: 25,
  currency: "KES",
  idempotencyKey: "550e8400-e29b-41d4-a716-446655440000",
};

describe("Wealthora API input validation", () => {
  test("accepts each currency KitePay currently supports", () => {
    for (const currency of ["USD", "KES", "EUR", "GBP"]) {
      expect(wealthoraTransferIntentSchema.safeParse({ ...validIntent, currency }).success).toBe(true);
    }
  });

  test("rejects unsupported currencies and non-positive amounts", () => {
    expect(wealthoraTransferIntentSchema.safeParse({ ...validIntent, currency: "NGN" }).success).toBe(false);
    expect(wealthoraTransferIntentSchema.safeParse({ ...validIntent, amount: 0 }).success).toBe(false);
  });

  test("rejects caller-supplied identity and balance fields", () => {
    expect(wealthoraTransferIntentSchema.safeParse({ ...validIntent, userId: "another-user" }).success).toBe(false);
    expect(wealthoraTransferIntentSchema.safeParse({ ...validIntent, balance: 500 }).success).toBe(false);
  });

  test("requires a transfer reference and rejects caller-supplied identity", () => {
    expect(wealthoraTransferStatusSchema.safeParse({ reference: "KP-123" }).success).toBe(true);
    expect(wealthoraTransferStatusSchema.safeParse({ reference: "KP-123", userId: "another-user" }).success).toBe(false);
  });
});