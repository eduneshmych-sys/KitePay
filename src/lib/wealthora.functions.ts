import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  WEALTHORA_CONTRACT_REQUIRED,
  wealthoraTransferIntentSchema,
  wealthoraTransferStatusSchema,
} from "@/lib/wealthora.schemas";

function unavailable(operation: string) {
  setResponseHeader("Cache-Control", "private, no-store");
  return {
    ok: false as const,
    operation,
    ...WEALTHORA_CONTRACT_REQUIRED,
  };
}

export const getWealthoraIntegrationStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    setResponseHeader("Cache-Control", "private, no-store");
    return {
      connected: false,
      transfersEnabled: false,
      ...WEALTHORA_CONTRACT_REQUIRED,
    };
  });

export const verifyWealthoraCustomer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async () => unavailable("verify_customer"));

export const getWealthoraAccount = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async () => unavailable("get_account"));

export const initiateWealthoraDeposit = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => wealthoraTransferIntentSchema.parse(input))
  .handler(async () => unavailable("initiate_deposit"));

export const requestWealthoraWithdrawal = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => wealthoraTransferIntentSchema.parse(input))
  .handler(async () => unavailable("request_withdrawal"));

export const getWealthoraTransferStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => wealthoraTransferStatusSchema.parse(input))
  .handler(async () => unavailable("get_transfer_status"));
