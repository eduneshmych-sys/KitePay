import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { partnerScopeSchema } from "@/lib/partner-api.schemas";
import { createPartnerCredential, sha256Hex } from "@/lib/partner-api.security";

const partnerIdInput = z.object({ partnerId: z.string().uuid() }).strict();
const roleStatusInput = z.object({ id: z.string().uuid(), status: z.enum(["pending", "active", "suspended"]) }).strict();

async function assertAdmin(supabase: Parameters<Parameters<typeof requireSupabaseAuth>[0]>[0] extends never ? never : unknown, userId: string): Promise<void> {
  const typedSupabase = supabase as { rpc: (name: "has_role", args: { _user_id: string; _role: string }) => Promise<{ data: boolean | null; error: unknown }> };
  const { data, error } = await typedSupabase.rpc("has_role", { _user_id: userId, _role: "admin" });
  if (error || data !== true) throw new Error("Administrator access required.");
}

function setPrivateHeaders(): void {
  setResponseHeader("Cache-Control", "private, no-store");
}

export const isCurrentUserAdmin = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    setPrivateHeaders();
    const { data, error } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (error) return { isAdmin: false };
    return { isAdmin: data === true };
  });

export const listPartnerAdminData = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    setPrivateHeaders();
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [{ data: partners, error: partnerError }, { data: credentials, error: credentialError }, { data: webhooks, error: webhookError }, { data: deliveries, error: deliveryError }] = await Promise.all([
      supabaseAdmin.from("integration_partners").select("id, slug, display_name, status, created_at, updated_at").order("created_at", { ascending: false }),
      supabaseAdmin.from("partner_credentials").select("id, partner_id, key_prefix, environment, scopes, created_at, expires_at, revoked_at, last_used_at").order("created_at", { ascending: false }).limit(100),
      supabaseAdmin.from("partner_webhook_subscriptions").select("id, partner_id, callback_url, secret_version, status, created_at, updated_at").order("created_at", { ascending: false }).limit(100),
      supabaseAdmin.from("partner_webhook_deliveries").select("id, event_id, partner_id, subscription_id, event_type, status, attempt_count, next_attempt_at, last_http_status, last_error_code, created_at").order("created_at", { ascending: false }).limit(100),
    ]);
    if (partnerError || credentialError || webhookError || deliveryError) throw new Error("Partner information is temporarily unavailable.");
    return {
      partners: partners ?? [],
      credentials: credentials ?? [],
      webhooks: webhooks ?? [],
      deliveries: deliveries ?? [],
    };
  });

export const createIntegrationPartner = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({
    slug: z.string().trim().min(2).max(63).regex(/^[a-z0-9][a-z0-9-]+$/),
    displayName: z.string().trim().min(2).max(120),
  }).strict().parse(input))
  .handler(async ({ data, context }) => {
    setPrivateHeaders();
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: partner, error } = await supabaseAdmin.from("integration_partners").insert({
      slug: data.slug,
      display_name: data.displayName,
      status: "pending",
    }).select("id, slug, display_name, status, created_at, updated_at").single();
    if (error || !partner) throw new Error(error?.code === "23505" ? "That partner ID is already registered." : "Partner could not be created.");
    return { partner };
  });

export const setIntegrationPartnerStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => roleStatusInput.parse(input))
  .handler(async ({ data, context }) => {
    setPrivateHeaders();
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: partner, error } = await supabaseAdmin.from("integration_partners").update({
      status: data.status,
      approved_by: data.status === "active" ? context.userId : null,
    }).eq("id", data.id).select("id, status").maybeSingle();
    if (error || !partner) throw new Error("Partner status could not be updated.");
    return { partner };
  });

export const issuePartnerCredential = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({
    partnerId: z.string().uuid(),
    scopes: z.array(partnerScopeSchema).min(1).max(6),
  }).strict().parse(input))
  .handler(async ({ data, context }) => {
    setPrivateHeaders();
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: partner, error: partnerError } = await supabaseAdmin.from("integration_partners")
      .select("id, status").eq("id", data.partnerId).maybeSingle();
    if (partnerError || !partner || partner.status === "suspended") throw new Error("An active or pending partner is required.");

    const apiKey = createPartnerCredential("test");
    const { data: credential, error } = await supabaseAdmin.from("partner_credentials").insert({
      partner_id: partner.id,
      key_hash: await sha256Hex(apiKey),
      key_prefix: apiKey.slice(0, 12),
      environment: "test",
      scopes: [...new Set(data.scopes)],
      created_by: context.userId,
    }).select("id, partner_id, key_prefix, environment, scopes, created_at").single();
    if (error || !credential) throw new Error("Partner credential could not be created.");
    return { credential, apiKey };
  });

export const revokePartnerCredential = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ credentialId: z.string().uuid() }).strict().parse(input))
  .handler(async ({ data, context }) => {
    setPrivateHeaders();
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: credential, error } = await supabaseAdmin.from("partner_credentials").update({
      revoked_at: new Date().toISOString(),
    }).eq("id", data.credentialId).is("revoked_at", null).select("id").maybeSingle();
    if (error || !credential) throw new Error("Credential is already revoked or was not found.");
    return { revoked: true };
  });

export const createPartnerWebhook = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({
    partnerId: z.string().uuid(),
    callbackUrl: z.string().url().max(2048),
  }).strict().parse(input))
  .handler(async ({ data, context }) => {
    setPrivateHeaders();
    await assertAdmin(context.supabase, context.userId);
    const { isAllowedWebhookUrl, encryptWebhookSecret, generateWebhookSecret } = await import("@/lib/partner-webhooks.server");
    if (!isAllowedWebhookUrl(data.callbackUrl)) throw new Error("Use a public HTTPS destination without an IP address or embedded credentials.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const secret = await generateWebhookSecret();
    const encrypted = await encryptWebhookSecret(secret);
    const { data: webhook, error } = await supabaseAdmin.from("partner_webhook_subscriptions").insert({
      partner_id: data.partnerId,
      callback_url: data.callbackUrl,
      secret_ciphertext: encrypted.ciphertext,
      secret_iv: encrypted.iv,
      status: "pending",
      created_by: context.userId,
    }).select("id, partner_id, callback_url, secret_version, status, created_at").single();
    if (error || !webhook) throw new Error(error?.code === "23505" ? "That webhook destination is already registered." : "Webhook destination could not be saved.");
    return { webhook, secret };
  });

export const rotatePartnerWebhookSecret = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ subscriptionId: z.string().uuid() }).strict().parse(input))
  .handler(async ({ data, context }) => {
    setPrivateHeaders();
    await assertAdmin(context.supabase, context.userId);
    const { encryptWebhookSecret, generateWebhookSecret } = await import("@/lib/partner-webhooks.server");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: existing, error: readError } = await supabaseAdmin.from("partner_webhook_subscriptions")
      .select("id, secret_version").eq("id", data.subscriptionId).maybeSingle();
    if (readError || !existing) throw new Error("Webhook destination was not found.");
    const secret = await generateWebhookSecret();
    const encrypted = await encryptWebhookSecret(secret);
    const { data: webhook, error } = await supabaseAdmin.from("partner_webhook_subscriptions").update({
      secret_ciphertext: encrypted.ciphertext,
      secret_iv: encrypted.iv,
      secret_version: existing.secret_version + 1,
      status: "pending",
    }).eq("id", existing.id).select("id, secret_version, status").single();
    if (error || !webhook) throw new Error("Webhook secret could not be rotated.");
    return { webhook, secret };
  });

export const setPartnerWebhookStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid(), status: z.enum(["pending", "active", "suspended"]) }).strict().parse(input))
  .handler(async ({ data, context }) => {
    setPrivateHeaders();
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: webhook, error } = await supabaseAdmin.from("partner_webhook_subscriptions")
      .update({ status: data.status }).eq("id", data.id)
      .select("id, status, secret_version").maybeSingle();
    if (error || !webhook) throw new Error("Webhook status could not be updated.");
    return { webhook };
  });

export const processPartnerWebhookQueue = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    setPrivateHeaders();
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { deliverQueuedWebhooks } = await import("@/lib/partner-webhooks.server");
    return await deliverQueuedWebhooks(supabaseAdmin);
  });

export const getPartnerAdminConstants = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    setPrivateHeaders();
    await assertAdmin(context.supabase, context.userId);
    return {
      scopes: ["identity:link", "wallets:read", "transactions:read", "transfers:request", "transfers:read", "webhooks:manage"],
      partnerApiAvailable: false,
      unavailableReason: "Rate-limit protection is awaiting approval before partner access is enabled.",
    };
  });

export const createPartnerIdInput = partnerIdInput;