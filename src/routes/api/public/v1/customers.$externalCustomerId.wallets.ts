import { createFileRoute } from "@tanstack/react-router";
import { externalCustomerIdSchema } from "@/lib/partner-api.schemas";

export const Route = createFileRoute("/api/public/v1/customers/$externalCustomerId/wallets")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const { authenticatePartnerRequest, finishPartnerResponse } = await import("@/lib/partner-api.server");
        const authResult = await authenticatePartnerRequest(request, "wallets:read");
        if (!authResult.ok) return authResult.response;
        const { context } = authResult;
        const externalCustomerId = externalCustomerIdSchema.safeParse(params.externalCustomerId);
        if (!externalCustomerId.success) {
          return finishPartnerResponse(context, request, {
            error: { code: "INVALID_CUSTOMER", message: "The external customer ID is invalid." },
            requestId: context.requestId,
          }, 400, "INVALID_CUSTOMER");
        }

        const { data: link, error: linkError } = await context.supabaseAdmin
          .from("partner_customer_links")
          .select("user_id")
          .eq("partner_id", context.partner.id)
          .eq("external_customer_id", externalCustomerId.data)
          .eq("status", "active")
          .maybeSingle();
        if (linkError || !link) {
          return finishPartnerResponse(context, request, {
            error: { code: "CUSTOMER_NOT_LINKED", message: "No linked KitePay customer was found." },
            requestId: context.requestId,
          }, 404, "CUSTOMER_NOT_LINKED");
        }

        const { data: wallets, error: walletError } = await context.supabaseAdmin
          .from("wallets")
          .select("id, currency, balance, pending_balance, status")
          .eq("user_id", link.user_id)
          .order("currency");
        if (walletError) {
          return finishPartnerResponse(context, request, {
            error: { code: "WALLETS_UNAVAILABLE", message: "Wallet information is temporarily unavailable." },
            requestId: context.requestId,
          }, 503, "WALLETS_UNAVAILABLE");
        }

        return finishPartnerResponse(context, request, {
          data: {
            externalCustomerId: externalCustomerId.data,
            wallets: (wallets ?? []).map((wallet) => ({
              walletId: wallet.id,
              currency: wallet.currency,
              availableBalance: Number(wallet.balance),
              pendingBalance: Number(wallet.pending_balance),
              status: wallet.status,
            })),
          },
          requestId: context.requestId,
        }, 200);
      },
    },
  },
});