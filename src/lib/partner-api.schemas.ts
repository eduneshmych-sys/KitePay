import { z } from "zod";

export const partnerCurrencies = ["USD", "KES", "EUR", "GBP"] as const;
export const partnerCurrencySchema = z.enum(partnerCurrencies);

export const partnerScopes = [
  "identity:link",
  "wallets:read",
  "transactions:read",
  "transfers:request",
  "transfers:read",
  "webhooks:manage",
] as const;
export const partnerScopeSchema = z.enum(partnerScopes);

export const externalCustomerIdSchema = z
  .string()
  .trim()
  .min(1)
  .max(160)
  .regex(/^[A-Za-z0-9._:@-]+$/);

export const partnerCustomerLinkSchema = z
  .object({
    externalCustomerId: externalCustomerIdSchema,
    linkCode: z.string().regex(/^[a-f0-9]{32}$/),
  })
  .strict();

export const partnerTransferIntentSchema = z
  .object({
    externalCustomerId: externalCustomerIdSchema,
    direction: z.enum(["deposit", "withdrawal"]),
    amount: z.number().finite().positive().max(100_000_000),
    currency: partnerCurrencySchema,
    idempotencyKey: z.string().trim().min(8).max(128).regex(/^[A-Za-z0-9._:-]+$/),
  })
  .strict()
  .refine((value) => hasTwoOrFewerDecimalPlaces(value.amount), {
    path: ["amount"],
    message: "Amount must use no more than two decimal places.",
  });

export const partnerHistoryQuerySchema = z
  .object({
    currency: partnerCurrencySchema.optional(),
    limit: z.coerce.number().int().min(1).max(100).default(25),
    offset: z.coerce.number().int().min(0).max(100_000).default(0),
  })
  .strict();

export const partnerIdSchema = z.string().uuid();
export const transferReferenceSchema = z.string().trim().min(1).max(128);

export function hasTwoOrFewerDecimalPlaces(amount: number): boolean {
  const decimalPart = amount.toString().split(".")[1];
  return decimalPart === undefined || decimalPart.length <= 2;
}