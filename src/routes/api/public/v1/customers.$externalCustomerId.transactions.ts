import { createFileRoute } from "@tanstack/react-router";
import { externalCustomerIdSchema, partnerHistoryQuerySchema } from "@/lib/partner-api.schemas";

export const Route = createFileRoute("/api/public/v1/customers/$externalCustomerId/transactions")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const { authenticatePartnerRequest, finishPartnerResponse } = await import("@/lib/partner-api.server");
        const authResult = await authenticatePartnerRequest(request, "transactions:read");
        if (!authResult.ok) return authResult.response;
        const { context } = authResult;
        const url = new URL(request.url);
        const customer = externalCustomerIdSchema.safeParse(params.externalCustomerId);
        const query = partnerHistoryQuerySchema.safeParse({
          currency: url.searchParams.get("currency") ?? undefined,
          limit: url.searchParams.get("limit") ?? undefined,
          offset: url.searchParams.get("offset") ?? undefined,
        });
        if (!customer.success || !query.success) {
          return finishPartnerResponse(context, request, {
            error: { code: "INVALID_REQUEST", message: "Customer ID or pagination filters are invalid." },
            requestId: context.requestId,
          }, 400, "INVALID_REQUEST");
        }

        const { data: link, error: linkError } = await context.supabaseAdmin
          .from("partner_customer_links")
          .select("user_id")
          .eq("partner_id", context.partner.id)
          .eq("external_customer_id", customer.data)
          .eq("status", "active")
          .maybeSingle();
        if (linkError || !link) {
          return finishPartnerResponse(context, request, {
            error: { code: "CUSTOMER_NOT_LINKED", message: "No linked KitePay customer was found." },
            requestId: context.requestId,
          }, 404, "CUSTOMER_NOT_LINKED");
        }

        let transactionQuery = context.supabaseAdmin
          .from("transactions")
          .select("reference, kind, source_amount, source_currency, destination_amount, destination_currency, status, created_at", { count: "exact" })
          .eq("user_id", link.user_id)
          .order("created_at", { ascending: false })
          .range(query.data.offset, query.data.offset + query.data.limit - 1);
        if (query.data.currency) transactionQuery = transactionQuery.eq("source_currency", query.data.currency);
        const { data: transactions, count, error: transactionError } = await transactionQuery;
        if (transactionError) {
          return finishPartnerResponse(context, request, {
            error: { code: "TRANSACTIONS_UNAVAILABLE", message: "Transaction history is temporarily unavailable." },
            requestId: context.requestId,
          }, 503, "TRANSACTIONS_UNAVAILABLE");
        }

        return finishPartnerResponse(context, request, {
          data: {
            externalCustomerId: customer.data,
            transactions: transactions ?? [],
            pagination: { limit: query.data.limit, offset: query.data.offset, total: count ?? 0 },
          },
          requestId: context.requestId,
        }, 200);
      },
    },
  },
});