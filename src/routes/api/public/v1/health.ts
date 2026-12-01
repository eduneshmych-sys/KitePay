import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/v1/health")({
  server: {
    handlers: {
      GET: async () => Response.json(
        {
          status: "ok",
          apiVersion: "1",
          partnerOperationsEnabled: false,
          blockedReason: "RATE_LIMITING_REVIEW_REQUIRED",
        },
        { headers: { "Cache-Control": "no-store" } },
      ),
    },
  },
});