import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, LockKeyhole, TrendingUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { KitePayShell } from "@/components/kitepay-shell";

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
              <span className="size-2 rounded-full bg-muted-foreground" /> Not connected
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
            <dd className="text-sm font-medium">None</dd>
          </div>
        </dl>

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