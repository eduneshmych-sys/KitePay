import { createFileRoute } from "@tanstack/react-router";
import { PARTNER_API_DISABLED_REASON, PARTNER_API_ENABLED } from "@/lib/partner-api.policy";

export const Route = createFileRoute("/api/public/v1/health")({
  server: {
    handlers: {
      GET: async () => Response.json(
        {
          status: "ok",
          apiVersion: "1",
          partnerOperationsEnabled: PARTNER_API_ENABLED,
          blockedReason: PARTNER_API_ENABLED ? null : "RATE_LIMITING_REVIEW_REQUIRED",
          message: PARTNER_API_ENABLED ? "Partner API is enabled." : PARTNER_API_DISABLED_REASON,
        },
        { headers: { "Cache-Control": "no-store" } },
      ),
    },
  },
});