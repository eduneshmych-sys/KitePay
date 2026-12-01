import { createFileRoute } from "@tanstack/react-router";
import { partnerCustomerLinkSchema } from "@/lib/partner-api.schemas";
import { sha256Hex } from "@/lib/partner-api.security";

export const Route = createFileRoute("/api/public/v1/customers/link")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { authenticatePartnerRequest, finishPartnerResponse, parsePartnerBody } = await import("@/lib/partner-api.server");
        const authResult = await authenticatePartnerRequest(request, "identity:link");
        if (!authResult.ok) return authResult.response;
        const { context } = authResult;
        const parsed = parsePartnerBody(context, partnerCustomerLinkSchema);
        if (!parsed.success) {
          return finishPartnerResponse(context, request, {
            error: { code: "INVALID_REQUEST", message: "Provide a valid external customer ID and link code." },
            requestId: context.requestId,
          }, 400, "INVALID_REQUEST");
        }

        const codeHash = await sha256Hex(parsed.data.linkCode);
        const { data: codeRow, error: codeError } = await context.supabaseAdmin
          .from("partner_link_codes")
          .select("id, user_id, expires_at")
          .eq("partner_id", context.partner.id)
          .eq("code_hash", codeHash)
          .is("used_at", null)
          .maybeSingle();
        if (codeError || !codeRow || Date.parse(codeRow.expires_at) <= Date.now()) {
          return finishPartnerResponse(context, request, {
            error: { code: "LINK_CODE_INVALID", message: "The link code is expired, already used, or invalid." },
            requestId: context.requestId,
          }, 400, "LINK_CODE_INVALID");
        }

        const { data: consumedCode, error: consumeError } = await context.supabaseAdmin
          .from("partner_link_codes")
          .update({ used_at: new Date().toISOString() })
          .eq("id", codeRow.id)
          .is("used_at", null)
          .gt("expires_at", new Date().toISOString())
          .select("id")
          .maybeSingle();
        if (consumeError || !consumedCode) {
          return finishPartnerResponse(context, request, {
            error: { code: "LINK_CODE_INVALID", message: "The link code is expired, already used, or invalid." },
            requestId: context.requestId,
          }, 409, "LINK_CODE_INVALID");
        }

        const { error: linkError } = await context.supabaseAdmin.from("partner_customer_links").insert({
          partner_id: context.partner.id,
          external_customer_id: parsed.data.externalCustomerId,
          user_id: codeRow.user_id,
          status: "active",
        });
        if (linkError) {
          const isConflict = linkError.code === "23505";
          return finishPartnerResponse(context, request, {
            error: {
              code: isConflict ? "CUSTOMER_ALREADY_LINKED" : "LINK_UNAVAILABLE",
              message: isConflict ? "This external customer or KitePay account is already linked." : "The account could not be linked.",
            },
            requestId: context.requestId,
          }, isConflict ? 409 : 503, isConflict ? "CUSTOMER_ALREADY_LINKED" : "LINK_UNAVAILABLE");
        }

        return finishPartnerResponse(context, request, {
          data: { externalCustomerId: parsed.data.externalCustomerId, linked: true },
          requestId: context.requestId,
        }, 201);
      },
    },
  },
});