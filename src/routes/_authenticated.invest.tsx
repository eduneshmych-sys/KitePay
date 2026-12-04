import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { ArrowLeft, LockKeyhole, TrendingUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { KitePayShell } from "@/components/kitepay-shell";
import { createWealthoraLinkCode, getWealthoraIntegrationStatus } from "@/lib/wealthora.functions";

export const Route = createFileRoute("/_authenticated/invest")({
  head: () => ({
    meta: [
      { title: "Invest — KitePay" },
      { name: "description", content: "Wealthora AI investment connection status in KitePay." },
      { property: "og:title", content: "Invest — KitePay" },
      { property: "og:description", content: "Check the Wealthora AI investment connection status in KitePay." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: InvestPage,
});

function InvestPage() {
  const getStatus = useServerFn(getWealthoraIntegrationStatus);
  const createLinkCode = useServerFn(createWealthoraLinkCode);
  const connection = useQuery({ queryKey: ["wealthora-status"], queryFn: () => getStatus() });
  const [linkCode, setLinkCode] = useState<{ code: string; expiresAt: string } | null>(null);
  const [linkMessage, setLinkMessage] = useState("");

  async function createCode() {
    setLinkMessage("");
    try {
      const result = await createLinkCode();
      if (result.ok) setLinkCode({ code: result.code, expiresAt: result.expiresAt });
      else setLinkMessage(result.message);
    } catch {
      setLinkMessage("A secure account-link code could not be created.");
    }
  }

  return (
    <KitePayShell>
      <div className="mx-auto max-w-2xl">
        <Link to="/" className="mb-5 inline-flex items-center gap-1 text-sm text-muted-foreground">
          <ArrowLeft className="size-4" /> Back to wallet
        </Link>

        <div className="flex items-start gap-4 border-b border-border pb-6">
          <span className="grid size-12 shrink-0 place-items-center rounded-lg bg-secondary text-primary">
            <TrendingUp className="size-6" />
          </span>
          <div>
            <h1 className="font-display text-2xl font-semibold">Invest with Wealthora AI</h1>
            <p className="mt-1 text-sm text-muted-foreground">Investment transfers are not available yet.</p>
          </div>
        </div>

        <section className="py-6" aria-labelledby="connection-status">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="connection-status" className="font-display text-lg font-semibold">Connection status</h2>
            <span className="inline-flex items-center gap-2 rounded-md border border-border px-3 py-1.5 text-sm text-muted-foreground">
              <span className="size-2 rounded-full bg-muted-foreground" /> {connection.data?.connected ? "Linked" : connection.data?.partnerConfigured ? "Not linked" : "Not configured"}
            </span>
          </div>
          <p className="mt-3 max-w-xl text-sm leading-6 text-muted-foreground">
            KitePay is waiting for Wealthora’s verified server endpoints and transfer rules. No wallet funds can be moved from this page.
          </p>
        </section>

        <dl className="divide-y divide-border border-y border-border">
          <div className="grid gap-1 py-4 sm:grid-cols-[1fr_auto] sm:items-center">
            <dt className="text-sm text-muted-foreground">KitePay wallet currencies</dt>
            <dd className="text-sm font-medium">USD · KES · EUR · GBP</dd>
          </div>
          <div className="grid gap-1 py-4 sm:grid-cols-[1fr_auto] sm:items-center">
            <dt className="text-sm text-muted-foreground">Wealthora supported currencies</dt>
            <dd className="text-sm font-medium">Not confirmed</dd>
          </div>
          <div className="grid gap-1 py-4 sm:grid-cols-[1fr_auto] sm:items-center">
            <dt className="text-sm text-muted-foreground">Linked investment account</dt>
            <dd className="text-sm font-medium">{connection.data?.connected ? "Linked" : "None"}</dd>
          </div>
        </dl>

        <section className="mt-6 border-b border-border pb-6" aria-labelledby="account-linking">
          <h2 id="account-linking" className="font-display text-lg font-semibold">Account linking</h2>
          <p className="mt-2 max-w-xl text-sm leading-6 text-muted-foreground">Account linking uses a short-lived, one-time code tied to your signed-in KitePay account. Sharing an email address alone never links accounts.</p>
          <Button type="button" className="mt-4" variant="outline" disabled={!connection.data?.linkingEnabled} onClick={createCode}>Create secure link code</Button>
          {!connection.data?.linkingEnabled && <p className="mt-2 text-xs text-muted-foreground">Linking remains unavailable until partner access and request protection are ready.</p>}
          {linkCode && <div className="mt-3 rounded-lg border border-border bg-card p-4"><p className="text-xs text-muted-foreground">One-time code · expires {new Date(linkCode.expiresAt).toLocaleTimeString()}</p><code className="mt-2 block break-all text-sm">{linkCode.code}</code></div>}
          {linkMessage && <p role="status" className="mt-2 text-sm text-muted-foreground">{linkMessage}</p>}
        </section>

        <div className="mt-6">
          <Button className="w-full sm:w-auto" disabled>
            <LockKeyhole className="size-4" /> Investment transfers unavailable
          </Button>
          <p className="mt-3 text-xs text-muted-foreground">
            Transfers will remain disabled until account verification, signed requests, currency rules, and both-system tests are complete.
          </p>
        </div>
      </div>
    </KitePayShell>
  );
}