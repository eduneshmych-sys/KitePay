import { createFileRoute } from "@tanstack/react-router";
import { partnerTransferIntentSchema } from "@/lib/partner-api.schemas";

export const Route = createFileRoute("/api/public/v1/transfers")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { authenticatePartnerRequest, finishPartnerResponse, parsePartnerBody } = await import("@/lib/partner-api.server");
        const authResult = await authenticatePartnerRequest(request, "transfers:request");
        if (!authResult.ok) return authResult.response;
        const { context } = authResult;
        const parsed = parsePartnerBody(context, partnerTransferIntentSchema);
        if (!parsed.success) {
          return finishPartnerResponse(context, request, {
            error: { code: "INVALID_REQUEST", message: "The transfer request is invalid." },
            requestId: context.requestId,
          }, 400, "INVALID_REQUEST");
        }

        const intent = parsed.data;
        const { data: link, error: linkError } = await context.supabaseAdmin
          .from("partner_customer_links")
          .select("user_id")
          .eq("partner_id", context.partner.id)
          .eq("external_customer_id", intent.externalCustomerId)
          .eq("status", "active")
          .maybeSingle();
        if (linkError || !link) {
          return finishPartnerResponse(context, request, {
            error: { code: "CUSTOMER_NOT_LINKED", message: "No linked KitePay customer was found." },
            requestId: context.requestId,
          }, 404, "CUSTOMER_NOT_LINKED");
        }

        const { data: wallet, error: walletError } = await context.supabaseAdmin
          .from("wallets")
          .select("id")
          .eq("user_id", link.user_id)
          .eq("currency", intent.currency)
          .eq("status", "active")
          .maybeSingle();
        if (walletError || !wallet) {
          return finishPartnerResponse(context, request, {
            error: { code: "UNSUPPORTED_WALLET_CURRENCY", message: "The customer has no active wallet for this currency." },
            requestId: context.requestId,
          }, 422, "UNSUPPORTED_WALLET_CURRENCY");
        }

        const { data: existing, error: existingError } = await context.supabaseAdmin
          .from("partner_transfer_requests")
          .select("reference, external_customer_id, direction, amount, currency, status, created_at")
          .eq("partner_id", context.partner.id)
          .eq("idempotency_key", intent.idempotencyKey)
          .maybeSingle();
        if (existingError) {
          return finishPartnerResponse(context, request, {
            error: { code: "TRANSFER_UNAVAILABLE", message: "The request could not be safely checked." },
            requestId: context.requestId,
          }, 503, "TRANSFER_UNAVAILABLE");
        }
        if (existing) {
          const sameIntent = existing.external_customer_id === intent.externalCustomerId
            && existing.direction === intent.direction
            && Number(existing.amount) === intent.amount
            && existing.currency === intent.currency;
          if (!sameIntent) {
            return finishPartnerResponse(context, request, {
              error: { code: "IDEMPOTENCY_CONFLICT", message: "This idempotency key was already used for a different request." },
              requestId: context.requestId,
            }, 409, "IDEMPOTENCY_CONFLICT");
          }
          return finishPartnerResponse(context, request, {
            data: {
              reference: existing.reference,
              status: existing.status,
              amount: Number(existing.amount),
              currency: existing.currency,
              direction: existing.direction,
              createdAt: existing.created_at,
              settlementEnabled: false,
              walletChanged: false,
            },
            requestId: context.requestId,
          }, 200);
        }

        const reference = `KP-PR-${crypto.randomUUID().replaceAll("-", "").slice(0, 20).toUpperCase()}`;
        const { data: transfer, error: insertError } = await context.supabaseAdmin
          .from("partner_transfer_requests")
          .insert({
            reference,
            partner_id: context.partner.id,
            user_id: link.user_id,
            wallet_id: wallet.id,
            external_customer_id: intent.externalCustomerId,
            direction: intent.direction,
            amount: intent.amount,
            currency: intent.currency,
            idempotency_key: intent.idempotencyKey,
            status: "awaiting_provider_contract",
          })
          .select("reference, status, amount, currency, direction, created_at")
          .single();
        if (insertError || !transfer) {
          const isConflict = insertError?.code === "23505";
          return finishPartnerResponse(context, request, {
            error: {
              code: isConflict ? "IDEMPOTENCY_CONFLICT" : "TRANSFER_UNAVAILABLE",
              message: isConflict ? "This idempotency key is already in use." : "The request could not be saved.",
            },
            requestId: context.requestId,
          }, isConflict ? 409 : 503, isConflict ? "IDEMPOTENCY_CONFLICT" : "TRANSFER_UNAVAILABLE");
        }

        const { data: subscriptions } = await context.supabaseAdmin
          .from("partner_webhook_subscriptions")
          .select("id")
          .eq("partner_id", context.partner.id)
          .eq("status", "active");
        if (subscriptions?.length) {
          const eventId = crypto.randomUUID();
          const payload = {
            eventId,
            eventType: "transfer.requested",
            createdAt: new Date().toISOString(),
            data: {
              reference: transfer.reference,
              direction: transfer.direction,
              amount: Number(transfer.amount),
              currency: transfer.currency,
              status: transfer.status,
            },
          };
          await context.supabaseAdmin.from("partner_webhook_deliveries").insert(
            subscriptions.map((subscription) => ({
              event_id: eventId,
              subscription_id: subscription.id,
              partner_id: context.partner.id,
              event_type: "transfer.requested",
              payload,
            })),
          );
        }

        return finishPartnerResponse(context, request, {
          data: {
            reference: transfer.reference,
            status: transfer.status,
            amount: Number(transfer.amount),
            currency: transfer.currency,
            direction: transfer.direction,
            settlementEnabled: false,
            walletChanged: false,
            createdAt: transfer.created_at,
          },
          requestId: context.requestId,
        }, 202);
      },
    },
  },
});