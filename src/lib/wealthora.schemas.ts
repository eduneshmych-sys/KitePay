import { z } from "zod";

export const wealthoraCurrencySchema = z.enum(["USD", "KES", "EUR", "GBP"]);

export const wealthoraTransferIntentSchema = z.object({
  amount: z.number().finite().positive().max(100_000_000),
  currency: wealthoraCurrencySchema,
  idempotencyKey: z.string().uuid(),
}).strict();

export const wealthoraTransferStatusSchema = z.object({
  reference: z.string().trim().min(1).max(128),
}).strict();

export const WEALTHORA_CONTRACT_REQUIRED = {
  code: "WEALTHORA_CONTRACT_REQUIRED",
  message: "Wealthora's official API contract is required before provider calls or wallet changes can be enabled.",
} as const;
