import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/wealthora/webhook")({
  server: {
    handlers: {
      POST: async () => Response.json(
        {
          code: "WEALTHORA_CONTRACT_REQUIRED",
          message: "Webhook processing is disabled until Wealthora's official signature and payload contract is confirmed.",
        },
        {
          status: 503,
          headers: { "Cache-Control": "no-store" },
        },
      ),
    },
  },
});
