import { createFileRoute } from "@tanstack/react-router";
import { transferReferenceSchema } from "@/lib/partner-api.schemas";

export const Route = createFileRoute("/api/public/v1/transfers/$reference")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const { authenticatePartnerRequest, finishPartnerResponse } = await import("@/lib/partner-api.server");
        const authResult = await authenticatePartnerRequest(request, "transfers:read");
        if (!authResult.ok) return authResult.response;
        const { context } = authResult;
        const reference = transferReferenceSchema.safeParse(params.reference);
        if (!reference.success) {
          return finishPartnerResponse(context, request, {
            error: { code: "INVALID_REFERENCE", message: "The transfer reference is invalid." },
            requestId: context.requestId,
          }, 400, "INVALID_REFERENCE");
        }
        const { data: transfer, error } = await context.supabaseAdmin
          .from("partner_transfer_requests")
          .select("reference, direction, amount, currency, status, created_at, updated_at")
          .eq("partner_id", context.partner.id)
          .eq("reference", reference.data)
          .maybeSingle();
        if (error || !transfer) {
          return finishPartnerResponse(context, request, {
            error: { code: "TRANSFER_NOT_FOUND", message: "No transfer request was found for this reference." },
            requestId: context.requestId,
          }, 404, "TRANSFER_NOT_FOUND");
        }
        return finishPartnerResponse(context, request, {
          data: {
            reference: transfer.reference,
            direction: transfer.direction,
            amount: Number(transfer.amount),
            currency: transfer.currency,
            status: transfer.status,
            createdAt: transfer.created_at,
            updatedAt: transfer.updated_at,
            settlementEnabled: false,
            walletChanged: false,
          },
          requestId: context.requestId,
        }, 200);
      },
    },
  },
});