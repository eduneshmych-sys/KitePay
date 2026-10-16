import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const currencies = ["USD", "KES", "EUR", "GBP"] as const;
const currency = z.enum(currencies);

export const getWalletData = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const [profileResult, walletsResult, transactionsResult] = await Promise.all([
      context.supabase.from("profiles").select("*").eq("user_id", context.userId).maybeSingle(),
      context.supabase.from("wallets").select("*").eq("user_id", context.userId).order("currency"),
      context.supabase.from("transactions").select("*").eq("user_id", context.userId).order("created_at", { ascending: false }).limit(100),
    ]);
    const error = profileResult.error ?? walletsResult.error ?? transactionsResult.error;
    if (error) throw new Error(error.message);
    return { profile: profileResult.data, wallets: walletsResult.data ?? [], transactions: transactionsResult.data ?? [] };
  });

export const initializeAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ fullName: z.string().trim().max(100).default(""), phone: z.string().trim().max(30).default(""), country: z.string().trim().min(2).max(80).default("Kenya"), preferredCurrency: currency.default("KES") }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.rpc("initialize_kitepay_account", { p_user_id: context.userId, p_full_name: data.fullName, p_phone: data.phone, p_country: data.country, p_preferred_currency: data.preferredCurrency });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const updateProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ fullName: z.string().trim().min(2).max(100), phone: z.string().trim().max(30), country: z.string().trim().min(2).max(80), preferredCurrency: currency }).parse(input))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("profiles").update({ full_name: data.fullName, phone: data.phone, country: data.country, preferred_currency: data.preferredCurrency }).eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const performWalletAction = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ kind: z.enum(["send", "receive", "deposit", "withdraw", "convert"]), sourceCurrency: currency, sourceAmount: z.number().positive().max(100000000), destinationCurrency: currency.nullable().default(null), destinationAmount: z.number().positive().nullable().default(null), counterparty: z.string().trim().max(120).nullable().default(null) }).parse(input))
  .handler(async ({ data, context }) => {
    if (["send", "receive"].includes(data.kind) && !data.counterparty) throw new Error("Enter a recipient or sender");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const optionalArgs = {
      ...(data.destinationCurrency ? { p_destination_currency: data.destinationCurrency } : {}),
      ...(data.destinationAmount ? { p_destination_amount: data.destinationAmount } : {}),
      ...(data.counterparty ? { p_counterparty: data.counterparty } : {}),
    };
    const { data: transactionId, error } = await supabaseAdmin.rpc("perform_wallet_action", {
      p_user_id: context.userId,
      p_kind: data.kind,
      p_source_currency: data.sourceCurrency,
      p_source_amount: data.sourceAmount,
      ...optionalArgs,
    });
    if (error) throw new Error(error.message.includes("Insufficient") ? "Insufficient balance" : error.message);
    return { transactionId };
  });

export const getExchangeRate = createServerFn({ method: "GET" })
  .inputValidator((input) => z.object({ from: currency, to: currency }).parse(input))
  .handler(async ({ data }) => {
    if (data.from === data.to) return { rate: 1, fetchedAt: new Date().toISOString() };
    // Free, keyless provider (ExchangeRate-API open access), updated daily, supports KES.
    const response = await fetch(`https://open.er-api.com/v6/latest/${data.from}`);
    if (!response.ok) throw new Error("Live rates are temporarily unavailable");
    const json = await response.json() as { result?: string; rates?: Record<string, number>; time_last_update_utc?: string };
    const rate = json.rates?.[data.to];
    if (json.result !== "success" || !rate || rate <= 0) throw new Error("Live rates are temporarily unavailable");
    return { rate, fetchedAt: json.time_last_update_utc ?? new Date().toISOString() };
  });
