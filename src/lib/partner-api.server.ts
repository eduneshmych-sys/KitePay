import type { Tables } from "@/integrations/supabase/types";
import { PARTNER_API_ENABLED } from "@/lib/partner-api.policy";
import {
  canonicalizePartnerRequest,
  isFreshPartnerTimestamp,
  sha256Hex,
  verifyPartnerRequestSignature,
} from "@/lib/partner-api.security";

const MAX_BODY_BYTES = 32_768;

export type PartnerAuthContext = {
  supabaseAdmin: typeof import("@/integrations/supabase/client.server").supabaseAdmin;
  partner: Pick<Tables<"integration_partners">, "id" | "slug" | "status">;
  credential: Pick<Tables<"partner_credentials">, "id" | "environment" | "scopes">;
  bodyText: string;
  requestId: string;
  startedAt: number;
  bodySha256: string;
};

export type PartnerAuthResult =
  | { ok: true; context: PartnerAuthContext }
  | { ok: false; response: Response };

function jsonResponse(body: unknown, status: number, requestId: string): Response {
  return Response.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "X-Request-Id": requestId,
    },
  });
}

function failure(code: string, message: string, status: number, requestId: string): Response {
  return jsonResponse({ error: { code, message }, requestId }, status, requestId);
}

async function readRequestBody(request: Request): Promise<{ bodyText: string } | { error: "too_large" | "invalid_utf8" }> {
  const declaredLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(declaredLength) && declaredLength > MAX_BODY_BYTES) return { error: "too_large" };
  const stream = request.clone().body;
  if (!stream) return { bodyText: "" };
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > MAX_BODY_BYTES) {
        await reader.cancel();
        return { error: "too_large" };
      }
      chunks.push(value);
    }
  } catch {
    return { error: "invalid_utf8" };
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return { bodyText: new TextDecoder("utf-8", { fatal: true }).decode(bytes) };
  } catch {
    return { error: "invalid_utf8" };
  }
}

async function writeAudit(
  context: PartnerAuthContext,
  request: Request,
  statusCode: number,
  errorCode: string | null,
): Promise<boolean> {
  const { error } = await context.supabaseAdmin.from("partner_api_audit_log").insert({
    request_id: context.requestId,
    partner_id: context.partner.id,
    credential_id: context.credential.id,
    method: request.method.toUpperCase(),
    path: new URL(request.url).pathname,
    status_code: statusCode,
    body_sha256: context.bodySha256,
    error_code: errorCode,
    duration_ms: Math.max(0, Date.now() - context.startedAt),
  });
  return !error;
}

export async function auditPartnerResponse(
  context: PartnerAuthContext,
  request: Request,
  response: Response,
  errorCode: string | null = null,
): Promise<Response> {
  const saved = await writeAudit(context, request, response.status, errorCode);
  if (saved) return response;
  return failure("AUDIT_UNAVAILABLE", "The request could not be recorded safely.", 503, context.requestId);
}

export async function authenticatePartnerRequest(
  request: Request,
  requiredScope: string,
): Promise<PartnerAuthResult> {
  const requestId = crypto.randomUUID();
  const startedAt = Date.now();
  const bodyResult = await readRequestBody(request);
  if ("error" in bodyResult && bodyResult.error === "too_large") {
    return { ok: false, response: failure("REQUEST_TOO_LARGE", "Request body exceeds 32 KB.", 413, requestId) };
  }
  if ("error" in bodyResult) {
    return { ok: false, response: failure("INVALID_BODY", "Request body must be valid UTF-8.", 400, requestId) };
  }
  const bodyText = bodyResult.bodyText;

  const apiKey = request.headers.get("x-kitepay-key") ?? "";
  const timestamp = request.headers.get("x-kitepay-timestamp") ?? "";
  const nonce = request.headers.get("x-kitepay-nonce") ?? "";
  const signature = request.headers.get("x-kitepay-signature") ?? "";
  if (!/^kp_(test|live)_[a-f0-9]{64}$/.test(apiKey) || !isFreshPartnerTimestamp(timestamp)) {
    return { ok: false, response: failure("INVALID_AUTHENTICATION", "Partner authentication failed.", 401, requestId) };
  }
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(nonce)) {
    return { ok: false, response: failure("INVALID_AUTHENTICATION", "Partner authentication failed.", 401, requestId) };
  }

  const url = new URL(request.url);
  const canonicalRequest = canonicalizePartnerRequest({
    method: request.method,
    pathname: `${url.pathname}${url.search}`,
    timestamp,
    nonce,
    body: bodyText,
  });
  if (!await verifyPartnerRequestSignature(apiKey, canonicalRequest, signature)) {
    return { ok: false, response: failure("INVALID_AUTHENTICATION", "Partner authentication failed.", 401, requestId) };
  }

  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const keyHash = await sha256Hex(apiKey);
  const { data: credential, error: credentialError } = await supabaseAdmin
    .from("partner_credentials")
    .select("id, partner_id, environment, scopes, expires_at, revoked_at")
    .eq("key_hash", keyHash)
    .is("revoked_at", null)
    .maybeSingle();

  if (credentialError || !credential || credential.environment !== apiKey.split("_")[1]) {
    return { ok: false, response: failure("INVALID_AUTHENTICATION", "Partner authentication failed.", 401, requestId) };
  }
  if (credential.expires_at && Date.parse(credential.expires_at) <= Date.now()) {
    return { ok: false, response: failure("INVALID_AUTHENTICATION", "Partner authentication failed.", 401, requestId) };
  }

  const { data: partner, error: partnerError } = await supabaseAdmin
    .from("integration_partners")
    .select("id, slug, status")
    .eq("id", credential.partner_id)
    .maybeSingle();
  if (partnerError || !partner || partner.status !== "active") {
    return { ok: false, response: failure("PARTNER_NOT_ACTIVE", "This partner is not enabled.", 403, requestId) };
  }

  const context: PartnerAuthContext = {
    supabaseAdmin,
    partner,
    credential: {
      id: credential.id,
      environment: credential.environment,
      scopes: credential.scopes,
    },
    bodyText,
    requestId,
    startedAt,
    bodySha256: await sha256Hex(bodyText),
  };

  if (!credential.scopes.includes(requiredScope)) {
    const response = failure("INSUFFICIENT_SCOPE", "The credential is not authorized for this operation.", 403, requestId);
    return { ok: false, response: await auditPartnerResponse(context, request, response, "INSUFFICIENT_SCOPE") };
  }

  const { data: nonceAccepted, error: nonceError } = await supabaseAdmin.rpc("consume_partner_request_nonce", {
    p_credential_id: credential.id,
    p_nonce: nonce,
    p_expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
  });
  if (nonceError) {
    const response = failure("AUTHENTICATION_UNAVAILABLE", "Partner authentication is temporarily unavailable.", 503, requestId);
    return { ok: false, response: await auditPartnerResponse(context, request, response, "AUTHENTICATION_UNAVAILABLE") };
  }
  if (!nonceAccepted) {
    const response = failure("REPLAY_DETECTED", "This signed request has already been used.", 409, requestId);
    return { ok: false, response: await auditPartnerResponse(context, request, response, "REPLAY_DETECTED") };
  }

  const { error: lastUsedError } = await supabaseAdmin
    .from("partner_credentials")
    .update({ last_used_at: new Date().toISOString() })
    .eq("id", credential.id);
  if (lastUsedError) {
    const response = failure("AUTHENTICATION_UNAVAILABLE", "Partner authentication is temporarily unavailable.", 503, requestId);
    return { ok: false, response: await auditPartnerResponse(context, request, response, "AUTHENTICATION_UNAVAILABLE") };
  }

  if (!PARTNER_API_ENABLED) {
    const response = failure(
      "RATE_LIMITING_REVIEW_REQUIRED",
      "Partner API access is disabled until request-limit protection is approved and enabled.",
      503,
      requestId,
    );
    return { ok: false, response: await auditPartnerResponse(context, request, response, "RATE_LIMITING_REVIEW_REQUIRED") };
  }

  return { ok: true, context };
}

export function partnerErrorResponse(code: string, message: string, status: number, requestId: string): Response {
  return failure(code, message, status, requestId);
}

export function parsePartnerBody<T>(
  auth: PartnerAuthContext,
  schema: { safeParse: (input: unknown) => { success: true; data: T } | { success: false } },
): { success: true; data: T } | { success: false } {
  try {
    return schema.safeParse(JSON.parse(auth.bodyText) as unknown);
  } catch {
    return { success: false };
  }
}

export async function finishPartnerResponse(
  auth: PartnerAuthContext,
  request: Request,
  body: unknown,
  status: number,
  errorCode: string | null = null,
): Promise<Response> {
  const response = Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store", "X-Request-Id": auth.requestId },
  });
  return auditPartnerResponse(auth, request, response, errorCode);
}