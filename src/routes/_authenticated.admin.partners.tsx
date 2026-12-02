import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState, type FormEvent } from "react";
import { Copy, KeyRound, Plus, RefreshCw, ShieldCheck, Webhook } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { KitePayShell } from "@/components/kitepay-shell";
import { partnerScopes } from "@/lib/partner-api.schemas";
import {
  createIntegrationPartner,
  createPartnerWebhook,
  getPartnerAdminConstants,
  issuePartnerCredential,
  listPartnerAdminData,
  processPartnerWebhookQueue,
  revokePartnerCredential,
  rotatePartnerWebhookSecret,
  setIntegrationPartnerStatus,
  setPartnerWebhookStatus,
} from "@/lib/partner-admin.functions";

export const Route = createFileRoute("/_authenticated/admin/partners")({
  head: () => ({
    meta: [
      { title: "Partner operations — KitePay" },
      { name: "description", content: "Manage approved integration partners, test credentials, and signed webhook delivery." },
      { property: "og:title", content: "Partner operations — KitePay" },
      { property: "og:description", content: "Manage KitePay partner access and webhook deliveries." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: PartnerAdminPage,
});

function PartnerAdminPage() {
  const queryClient = useQueryClient();
  const getPartners = useServerFn(listPartnerAdminData);
  const getConstants = useServerFn(getPartnerAdminConstants);
  const createPartner = useServerFn(createIntegrationPartner);
  const setPartnerStatus = useServerFn(setIntegrationPartnerStatus);
  const issueCredential = useServerFn(issuePartnerCredential);
  const revokeCredential = useServerFn(revokePartnerCredential);
  const createWebhook = useServerFn(createPartnerWebhook);
  const rotateWebhook = useServerFn(rotatePartnerWebhookSecret);
  const setWebhookStatus = useServerFn(setPartnerWebhookStatus);
  const processQueue = useServerFn(processPartnerWebhookQueue);
  const data = useQuery({ queryKey: ["partner-admin"], queryFn: () => getPartners() });
  const constants = useQuery({ queryKey: ["partner-admin-constants"], queryFn: () => getConstants() });
  const [partnerName, setPartnerName] = useState("Wealthora AI");
  const [partnerSlug, setPartnerSlug] = useState("wealthora-ai");
  const [scopes, setScopes] = useState<string[]>(["identity:link", "wallets:read", "transactions:read", "transfers:read"]);
  const [webhookUrls, setWebhookUrls] = useState<Record<string, string>>({});
  const [revealedSecret, setRevealedSecret] = useState("");
  const [message, setMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function runAction(action: () => Promise<unknown>, successMessage: string) {
    setBusy(true);
    setErrorMessage("");
    setMessage("");
    try {
      await action();
      await queryClient.invalidateQueries({ queryKey: ["partner-admin"] });
      setMessage(successMessage);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "The action could not be completed.");
    } finally {
      setBusy(false);
    }
  }

  async function submitPartner(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await runAction(() => createPartner({ data: { slug: partnerSlug, displayName: partnerName } }), "Partner added in pending status.");
  }

  async function submitCredential(partnerId: string) {
    setBusy(true);
    setErrorMessage("");
    setMessage("");
    try {
      const result = await issueCredential({ data: { partnerId, scopes: scopes as (typeof partnerScopes)[number][] } });
      setRevealedSecret(result.apiKey);
      await queryClient.invalidateQueries({ queryKey: ["partner-admin"] });
      setMessage("Test credential created. Copy it now; it will not be shown again.");
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Credential could not be created.");
    } finally {
      setBusy(false);
    }
  }

  async function submitWebhook(partnerId: string) {
    const callbackUrl = webhookUrls[partnerId]?.trim() ?? "";
    setBusy(true);
    setErrorMessage("");
    setMessage("");
    try {
      const result = await createWebhook({ data: { partnerId, callbackUrl } });
      setRevealedSecret(result.secret);
      setWebhookUrls((current) => ({ ...current, [partnerId]: "" }));
      await queryClient.invalidateQueries({ queryKey: ["partner-admin"] });
      setMessage("Webhook added as pending. Copy the signing secret now; it will not be shown again.");
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Webhook could not be created.");
    } finally {
      setBusy(false);
    }
  }

  async function copyRevealedSecret() {
    if (!revealedSecret || typeof navigator === "undefined" || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(revealedSecret);
      setMessage("Secret copied to clipboard.");
    } catch {
      setErrorMessage("Clipboard access was unavailable. Select and copy the secret manually.");
    }
  }

  if (data.isLoading) return <KitePayShell title="Partner operations"><p className="text-sm text-muted-foreground">Loading partner records…</p></KitePayShell>;
  if (data.error) return <KitePayShell title="Partner operations"><p className="rounded-lg border border-destructive/40 bg-card p-5 text-sm text-destructive">{data.error.message.includes("Administrator access") ? "Administrator access is required." : "Partner records could not be loaded."}</p></KitePayShell>;

  const partners = data.data?.partners ?? [];
  const credentials = data.data?.credentials ?? [];
  const webhooks = data.data?.webhooks ?? [];
  const deliveries = data.data?.deliveries ?? [];

  return (
    <KitePayShell title="Partner operations" subtitle="Control partner access, test credentials, and webhook delivery.">
      <section className="border-y border-border py-5" aria-label="Partner API status">
        <div className="flex items-start gap-3">
          <ShieldCheck className="mt-0.5 size-5 shrink-0 text-primary" />
          <div>
            <h2 className="font-display text-base font-semibold">External access is paused</h2>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">
              {constants.data?.unavailableReason ?? "Request-limit protection must be approved before partner API calls are enabled."}
              Transfer requests, when accepted later, will remain pending until an approved provider confirms settlement.
            </p>
          </div>
        </div>
      </section>

      {(message || errorMessage) && <p role="status" className={`mt-4 text-sm ${errorMessage ? "text-destructive" : "text-primary"}`}>{errorMessage || message}</p>}

      {revealedSecret && (
        <section className="mt-5 rounded-lg border border-border bg-card p-4" aria-label="New secret">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-semibold">Copy this secret now</p>
              <code className="mt-2 block break-all rounded-md bg-background p-3 text-xs">{revealedSecret}</code>
            </div>
            <Button type="button" variant="outline" size="icon" aria-label="Copy secret" title="Copy secret" onClick={copyRevealedSecret}>
              <Copy className="size-4" />
            </Button>
          </div>
          <Button type="button" variant="ghost" className="mt-2 h-8 px-2 text-xs" onClick={() => setRevealedSecret("")}>Hide secret</Button>
        </section>
      )}

      <section className="mt-7" aria-labelledby="register-partner">
        <h2 id="register-partner" className="font-display text-lg font-semibold">Register partner</h2>
        <form onSubmit={submitPartner} className="mt-3 grid gap-3 rounded-lg border border-border bg-card p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <div><Label htmlFor="partner-name">Partner name</Label><Input id="partner-name" value={partnerName} onChange={(event) => setPartnerName(event.target.value)} minLength={2} maxLength={120} required className="mt-1.5" /></div>
          <div><Label htmlFor="partner-slug">Partner ID</Label><Input id="partner-slug" value={partnerSlug} onChange={(event) => setPartnerSlug(event.target.value)} pattern="[a-z0-9][a-z0-9-]+" minLength={2} maxLength={63} required className="mt-1.5" /></div>
          <Button disabled={busy} className="h-10"><Plus className="size-4" /> Add partner</Button>
        </form>
      </section>

      <section className="mt-8" aria-labelledby="partners-heading">
        <div className="flex items-center justify-between gap-4">
          <h2 id="partners-heading" className="font-display text-lg font-semibold">Registered partners</h2>
          <span className="text-xs text-muted-foreground">{partners.length} total</span>
        </div>
        <div className="mt-3 space-y-4">
          {partners.map((partner) => {
            const partnerCredentials = credentials.filter((credential) => credential.partner_id === partner.id);
            const partnerWebhooks = webhooks.filter((webhook) => webhook.partner_id === partner.id);
            const partnerDeliveries = deliveries.filter((delivery) => delivery.partner_id === partner.id);
            return (
              <article key={partner.id} className="rounded-lg border border-border bg-card p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div><h3 className="font-display text-base font-semibold">{partner.display_name}</h3><p className="mt-1 text-xs text-muted-foreground">{partner.slug} · Added {new Date(partner.created_at).toLocaleDateString()}</p></div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-md border border-border px-2 py-1 text-xs capitalize text-muted-foreground">{partner.status}</span>
                    {partner.status !== "active" ? <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => runAction(() => setPartnerStatus({ data: { id: partner.id, status: "active" } }), "Partner activated.")}>Approve</Button> : <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => runAction(() => setPartnerStatus({ data: { id: partner.id, status: "suspended" } }), "Partner suspended.")}>Suspend</Button>}
                  </div>
                </div>

                <div className="mt-5 border-t border-border pt-4">
                  <div className="flex items-center gap-2"><KeyRound className="size-4 text-primary" /><h4 className="text-sm font-semibold">API credentials</h4></div>
                  <fieldset className="mt-3 flex flex-wrap gap-x-4 gap-y-2">
                    <legend className="sr-only">Credential permissions</legend>
                    {partnerScopes.map((scope) => <label key={scope} className="flex items-center gap-2 text-xs text-muted-foreground"><input type="checkbox" checked={scopes.includes(scope)} onChange={() => setScopes((current) => current.includes(scope) ? current.filter((item) => item !== scope) : [...current, scope])} className="accent-primary" />{scope}</label>)}
                  </fieldset>
                  <Button type="button" variant="outline" size="sm" className="mt-3" disabled={busy || scopes.length === 0} onClick={() => submitCredential(partner.id)}>Create test credential</Button>
                  <div className="mt-3 divide-y divide-border">
                    {partnerCredentials.length === 0 && <p className="py-2 text-xs text-muted-foreground">No credentials issued.</p>}
                    {partnerCredentials.map((credential) => <div key={credential.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs">
                      <div className="min-w-0"><code>{credential.key_prefix}…</code><span className="ml-2 text-muted-foreground">{credential.environment} · {credential.scopes.join(", ")}</span><p className="mt-1 text-muted-foreground">{credential.revoked_at ? "Revoked" : credential.last_used_at ? `Used ${new Date(credential.last_used_at).toLocaleString()}` : "Never used"}</p></div>
                      {!credential.revoked_at && <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => runAction(() => revokeCredential({ data: { credentialId: credential.id } }), "Credential revoked.")}>Revoke</Button>}
                    </div>)}
                  </div>
                </div>

                <div className="mt-5 border-t border-border pt-4">
                  <div className="flex items-center gap-2"><Webhook className="size-4 text-primary" /><h4 className="text-sm font-semibold">Signed webhooks</h4></div>
                  <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_auto]">
                    <Input type="url" inputMode="url" placeholder="https://partner.example/events" value={webhookUrls[partner.id] ?? ""} onChange={(event) => setWebhookUrls((current) => ({ ...current, [partner.id]: event.target.value }))} aria-label={`Webhook address for ${partner.display_name}`} />
                    <Button type="button" variant="outline" disabled={busy || !webhookUrls[partner.id]?.trim()} onClick={() => submitWebhook(partner.id)}>Add webhook</Button>
                  </div>
                  <div className="mt-3 divide-y divide-border">
                    {partnerWebhooks.length === 0 && <p className="py-2 text-xs text-muted-foreground">No webhook destinations registered.</p>}
                    {partnerWebhooks.map((webhook) => <div key={webhook.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs">
                      <div className="min-w-0"><p className="break-all">{webhook.callback_url}</p><p className="mt-1 text-muted-foreground">{webhook.status} · secret version {webhook.secret_version}</p></div>
                      <div className="flex gap-2">
                        <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => { setBusy(true); void rotateWebhook({ data: { subscriptionId: webhook.id } }).then((result) => { setRevealedSecret(result.secret); setMessage("New signing secret created. Copy it now; the destination is paused until activated."); return queryClient.invalidateQueries({ queryKey: ["partner-admin"] }); }).catch((error: unknown) => setErrorMessage(error instanceof Error ? error.message : "Secret rotation failed.")).finally(() => setBusy(false)); }}><RefreshCw className="size-3.5" /> Rotate</Button>
                        <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => runAction(() => setWebhookStatus({ data: { id: webhook.id, status: webhook.status === "active" ? "suspended" : "active" } }), webhook.status === "active" ? "Webhook suspended." : "Webhook activated.")}>{webhook.status === "active" ? "Suspend" : "Activate"}</Button>
                      </div>
                    </div>)}
                  </div>
                </div>

                <div className="mt-5 border-t border-border pt-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h4 className="text-sm font-semibold">Webhook delivery history</h4>
                    <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => runAction(async () => processQueue(), "Due webhook deliveries processed.")}><RefreshCw className="size-3.5" /> Retry due events</Button>
                  </div>
                  <div className="mt-2 divide-y divide-border">
                    {partnerDeliveries.length === 0 && <p className="py-2 text-xs text-muted-foreground">No delivery events recorded.</p>}
                    {partnerDeliveries.slice(0, 8).map((delivery) => <div key={delivery.id} className="flex flex-wrap justify-between gap-2 py-2 text-xs">
                      <div><p>{delivery.event_type} · {delivery.status}</p><p className="mt-1 text-muted-foreground">{delivery.event_id} · {delivery.attempt_count} attempts</p></div>
                      <p className="text-muted-foreground">{delivery.last_http_status ?? delivery.last_error_code ?? "Queued"}</p>
                    </div>)}
                  </div>
                </div>
              </article>
            );
          })}
          {partners.length === 0 && <p className="border-y border-border py-6 text-sm text-muted-foreground">No integration partners are registered.</p>}
        </div>
      </section>
    </KitePayShell>
  );
}