import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { bytesToHex } from "@/lib/partner-api.security";

type AdminClient = SupabaseClient<Database>;

const encoder = new TextEncoder();
const MAX_ATTEMPTS = 8;

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  return buffer;
}

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function fromBase64(value: string): Uint8Array | null {
  try {
    const binary = atob(value);
    return Uint8Array.from(binary, (char) => char.charCodeAt(0));
  } catch {
    return null;
  }
}

async function webhookEncryptionKey(): Promise<CryptoKey> {
  const configuredSecret = process.env["PARTNER_WEBHOOK_ENCRYPTION_KEY"];
  if (!configuredSecret) throw new Error("Webhook encryption is not configured.");
  const digest = await crypto.subtle.digest("SHA-256", toArrayBuffer(encoder.encode(configuredSecret)));
  return crypto.subtle.importKey("raw", digest, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}

export async function generateWebhookSecret(): Promise<string> {
  return bytesToHex(crypto.getRandomValues(new Uint8Array(32)));
}

export async function encryptWebhookSecret(secret: string): Promise<{ ciphertext: string; iv: string }> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt({ name: "AES-GCM", iv: toArrayBuffer(iv) }, await webhookEncryptionKey(), toArrayBuffer(encoder.encode(secret)));
  return { ciphertext: toBase64(new Uint8Array(encrypted)), iv: toBase64(iv) };
}

export async function decryptWebhookSecret(ciphertext: string, iv: string): Promise<string> {
  const encrypted = fromBase64(ciphertext);
  const initializationVector = fromBase64(iv);
  if (!encrypted || !initializationVector || initializationVector.length !== 12) {
    throw new Error("Webhook secret data is invalid.");
  }
  const plain = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: toArrayBuffer(initializationVector) },
    await webhookEncryptionKey(),
    toArrayBuffer(encrypted),
  );
  return new TextDecoder().decode(plain);
}

export function isAllowedWebhookUrl(rawUrl: string): boolean {
  try {
    const url = new URL(rawUrl);
    const host = url.hostname.toLowerCase();
    if (url.protocol !== "https:" || url.username || url.password || url.hash || url.search) return false;
    if (!host.includes(".") || host === "localhost" || host.endsWith(".localhost")) return false;
    if ([".local", ".internal", ".lan", ".home", ".test", ".invalid"].some((suffix) => host.endsWith(suffix))) return false;
    if (/^(?:\d{1,3}\.){3}\d{1,3}$/.test(host) || host.startsWith("[") || host.includes(":")) return false;
    if (host === "metadata.google.internal" || host === "169.254.169.254") return false;
    return true;
  } catch {
    return false;
  }
}

async function signWebhook(secret: string, timestamp: string, body: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", toArrayBuffer(encoder.encode(secret)), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("HMAC", key, toArrayBuffer(encoder.encode(`${timestamp}.${body}`)));
  return bytesToHex(new Uint8Array(signature));
}

export async function deliverQueuedWebhooks(supabaseAdmin: AdminClient): Promise<{ delivered: number; retried: number; failed: number }> {
  const now = new Date();
  const { data: activeSubscriptions, error: subscriptionsError } = await supabaseAdmin
    .from("partner_webhook_subscriptions")
    .select("id, callback_url, secret_ciphertext, secret_iv, status")
    .eq("status", "active");
  if (subscriptionsError) throw new Error("Webhook destinations could not be read.");
  const activeById = new Map((activeSubscriptions ?? []).map((subscription) => [subscription.id, subscription]));
  if (activeById.size === 0) return { delivered: 0, retried: 0, failed: 0 };
  const { data: deliveries, error } = await supabaseAdmin
    .from("partner_webhook_deliveries")
    .select("id, event_id, subscription_id, event_type, payload, status, attempt_count")
    .in("status", ["queued", "retry"])
    .in("subscription_id", [...activeById.keys()])
    .lte("next_attempt_at", now.toISOString())
    .order("next_attempt_at")
    .limit(10);
  if (error) throw new Error("Webhook queue could not be read.");

  let delivered = 0;
  let retried = 0;
  let failed = 0;

  for (const delivery of deliveries ?? []) {
    const nextAttempt = delivery.attempt_count + 1;
    const subscription = activeById.get(delivery.subscription_id);

    let responseStatus: number | null = null;
    let errorCode: string | null = null;
    let success = false;
    let retryable = true;

    if (!subscription) {
      errorCode = "subscription_missing";
      retryable = false;
    } else if (!isAllowedWebhookUrl(subscription.callback_url)) {
      errorCode = "destination_rejected";
      retryable = false;
    } else {
      try {
        const body = JSON.stringify(delivery.payload);
        const timestamp = Math.floor(Date.now() / 1000).toString();
        const secret = await decryptWebhookSecret(subscription.secret_ciphertext, subscription.secret_iv);
        const signature = await signWebhook(secret, timestamp, body);
        const response = await fetch(subscription.callback_url, {
          method: "POST",
          redirect: "manual",
          signal: AbortSignal.timeout(5_000),
          headers: {
            "Content-Type": "application/json",
            "X-KitePay-Event-Id": delivery.event_id,
            "X-KitePay-Timestamp": timestamp,
            "X-KitePay-Signature": `sha256=${signature}`,
          },
          body,
        });
        responseStatus = response.status;
        success = response.status >= 200 && response.status < 300;
        retryable = response.status === 429 || response.status >= 500;
        if (!success) errorCode = response.status >= 300 && response.status < 400 ? "redirect_blocked" : "destination_rejected_request";
      } catch {
        errorCode = "delivery_failed";
      }
    }

    const exhausted = !success && (!retryable || nextAttempt >= MAX_ATTEMPTS);
    const nextStatus = success ? "delivered" : exhausted ? "dead" : "retry";
    const backoffSeconds = Math.min(3_600, 30 * (2 ** Math.max(0, nextAttempt - 1)));
    const nextAttemptAt = new Date(Date.now() + backoffSeconds * 1_000).toISOString();
    const { error: updateError } = await supabaseAdmin
      .from("partner_webhook_deliveries")
      .update({
        status: nextStatus,
        attempt_count: nextAttempt,
        next_attempt_at: success || exhausted ? now.toISOString() : nextAttemptAt,
        last_http_status: responseStatus,
        last_error_code: success ? null : errorCode,
      })
      .eq("id", delivery.id);
    if (updateError) {
      failed += 1;
      continue;
    }
    if (success) delivered += 1;
    else if (exhausted) failed += 1;
    else retried += 1;
  }

  return { delivered, retried, failed };
}