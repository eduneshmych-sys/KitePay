import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { createOneTimeLinkCode, sha256Hex } from "@/lib/partner-api.security";
import { PARTNER_API_ENABLED } from "@/lib/partner-api.policy";
import {
  WEALTHORA_CONTRACT_REQUIRED,
  wealthoraTransferIntentSchema,
  wealthoraTransferStatusSchema,
} from "@/lib/wealthora.schemas";

function unavailable(operation: string) {
  setResponseHeader("Cache-Control", "private, no-store");
  return {
    ok: false as const,
    operation,
    ...WEALTHORA_CONTRACT_REQUIRED,
  };
}

export const getWealthoraIntegrationStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: partner, error: partnerError } = await supabaseAdmin
      .from("integration_partners")
      .select("id, status")
      .eq("slug", "wealthora-ai")
      .maybeSingle();
    if (partnerError) throw new Error("Wealthora connection status is unavailable.");
    const { data: link, error: linkError } = partner
      ? await supabaseAdmin.from("partner_customer_links").select("id").eq("partner_id", partner.id).eq("user_id", context.userId).eq("status", "active").maybeSingle()
      : { data: null, error: null };
    if (linkError) throw new Error("Wealthora connection status is unavailable.");
    return {
      connected: Boolean(partner?.status === "active" && link),
      partnerConfigured: Boolean(partner),
      linkingEnabled: Boolean(partner?.status === "active" && PARTNER_API_ENABLED),
      transfersEnabled: false,
      ...WEALTHORA_CONTRACT_REQUIRED,
    };
  });

export const createWealthoraLinkCode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    if (!PARTNER_API_ENABLED) {
      return { ok: false as const, code: "RATE_LIMITING_REVIEW_REQUIRED", message: "Account linking is paused until request-limit protection is approved." };
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: partner, error: partnerError } = await supabaseAdmin
      .from("integration_partners")
      .select("id, status")
      .eq("slug", "wealthora-ai")
      .maybeSingle();
    if (partnerError) throw new Error("A Wealthora link code could not be created.");
    if (!partner || partner.status !== "active") {
      return { ok: false as const, code: "WEALTHORA_PARTNER_NOT_READY", message: "Wealthora account linking is not available yet." };
    }

    const { error: invalidateError } = await supabaseAdmin.from("partner_link_codes")
      .update({ used_at: new Date().toISOString() })
      .eq("partner_id", partner.id)
      .eq("user_id", context.userId)
      .is("used_at", null);
    if (invalidateError) throw new Error("A Wealthora link code could not be created.");

    const code = createOneTimeLinkCode();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
    const { error: insertError } = await supabaseAdmin.from("partner_link_codes").insert({
      partner_id: partner.id,
      user_id: context.userId,
      code_hash: await sha256Hex(code),
      expires_at: expiresAt,
    });
    if (insertError) throw new Error("A Wealthora link code could not be created.");
    return { ok: true as const, code, expiresAt };
  });

export const verifyWealthoraCustomer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async () => unavailable("verify_customer"));

export const getWealthoraAccount = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async () => unavailable("get_account"));

export const initiateWealthoraDeposit = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => wealthoraTransferIntentSchema.parse(input))
  .handler(async () => unavailable("initiate_deposit"));

export const requestWealthoraWithdrawal = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => wealthoraTransferIntentSchema.parse(input))
  .handler(async () => unavailable("request_withdrawal"));

export const getWealthoraTransferStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => wealthoraTransferStatusSchema.parse(input))
  .handler(async () => unavailable("get_transfer_status"));
