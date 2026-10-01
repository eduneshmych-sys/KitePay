import { createFileRoute } from "@tanstack/react-router";
import type { ReactNode } from "react";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Dashboard — Karamu wallet" },
      { name: "description", content: "Your balances, wallets, savings and recent activity in one place." },
      { property: "og:title", content: "Dashboard — Karamu wallet" },
      { property: "og:description", content: "Your balances, wallets, savings and recent activity in one place." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Dashboard,
});

const Icon = ({ d, size = "size-4" }: { d: ReactNode; size?: string }) => (
  <svg className={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">{d}</svg>
);
const icons = {
  send: <path d="M2 8h11M9 4l4 4-4 4" />,
  receive: <path d="M14 8H3M7 4L3 8l4 4" />,
  deposit: <path d="M8 2v9M4 7l4 4 4-4M3 13h10" />,
  withdraw: <path d="M8 14V5M4 9l4-4 4 4M3 3h10" />,
  convert: <path d="M3 6h10M11 3l3 3-3 3M13 10H3M5 13l-3-3 3-3" />,
  lock: <><rect x="3" y="7" width="10" height="6" rx="1.5" /><path d="M5 7V5a3 3 0 0 1 6 0v2" /></>,
};

const actions = [
  ["Send", icons.send, true], ["Receive", icons.receive], ["Deposit", icons.deposit],
  ["Withdraw", icons.withdraw], ["Convert", icons.convert], ["Lock", icons.lock],
] as const;

const wallets = [
  { code: "USD", amount: "$4,200.00", tag: "Primary", sub: "Checking ···· 4821", primary: true },
  { code: "KES", amount: "KSh 820,300", tag: "M-Pesa", sub: "Mobile ···· 712" },
  { code: "EUR", amount: "€3,150.00", tag: "Savings", sub: "Savings ···· 9034" },
  { code: "GBP", amount: "£1,040.00", tag: "Card", sub: "Card ···· 2210" },
];

const activity = [
  { title: "Sent to Amina O.", time: "Today · 09:14", amount: "-$120.00", status: "Completed", icon: icons.send, tone: "primary" },
  { title: "Received from Jomo K.", time: "Yesterday · 18:02", amount: "+KSh 45,000", status: "Completed", icon: icons.receive, tone: "plain", positive: true },
  { title: "Converted USD to EUR", time: "Mon · 11:30", amount: "€500.00", status: "Pending", icon: icons.convert, tone: "accent" },
];

const toneCls = { primary: "bg-primary/15 text-primary", accent: "bg-accent/15 text-accent", plain: "bg-secondary text-foreground" };

function Dashboard() {
  return (
    <div className="relative min-h-screen w-full overflow-hidden bg-background font-sans text-foreground">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -left-24 top-[-10%] h-[420px] w-[420px] rounded-full bg-primary/25 blur-3xl" />
        <div className="absolute right-[-15%] top-[30%] h-[380px] w-[380px] rounded-full bg-accent/20 blur-3xl" />
        <div className="absolute inset-0 animate-drift">
          <div className="absolute left-[-10%] top-[18%] h-[140%] w-[46%] -rotate-[18deg] bg-glass backdrop-blur-2xl ring-1 ring-border" />
        </div>
        <div className="absolute inset-0 animate-drift2">
          <div className="absolute right-[-12%] top-[42%] h-[150%] w-[42%] -rotate-[14deg] bg-glass backdrop-blur-2xl ring-1 ring-border" />
        </div>
      </div>

      <main className="relative mx-auto flex min-h-screen max-w-md flex-col px-5 pb-28 pt-6">
        <header className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="grid size-9 place-items-center rounded-lg bg-primary font-display text-sm font-semibold text-primary-foreground">K</div>
            <div className="leading-none">
              <p className="font-display text-base font-semibold tracking-tight">Karamu</p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">Multi-currency wallet</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-accent/15 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.15em] text-accent ring-1 ring-accent/30">
              <span className="size-1.5 rounded-full bg-accent" /> Sandbox
            </span>
            <div className="grid size-9 place-items-center rounded-full bg-secondary text-xs font-semibold ring-1 ring-border">AM</div>
          </div>
        </header>

        <section className="mt-7">
          <p className="text-[11px] uppercase tracking-[0.2em] text-muted-foreground">Total balance</p>
          <div className="mt-1 flex items-end gap-2">
            <span className="font-display text-[44px] font-semibold leading-none tracking-tight">
              $12,480<span className="text-2xl text-muted-foreground">.50</span>
            </span>
            <span className="mb-1.5 rounded-md bg-secondary px-1.5 py-0.5 text-xs font-medium text-muted-foreground ring-1 ring-border">USD</span>
          </div>
          <p className="mt-2 text-sm text-muted-foreground">≈ KSh 1,620,400 · +2.4% this week</p>
        </section>

        <section className="mt-6 grid grid-cols-3 gap-2">
          {actions.map(([label, d, hi]) => (
            <button key={label} className="glass-tile flex flex-col items-center gap-2 py-3 transition hover:bg-secondary">
              <span className={`grid size-9 place-items-center rounded-full ${hi ? toneCls.primary : toneCls.plain}`}><Icon d={d} /></span>
              <span className="text-xs font-medium">{label}</span>
            </button>
          ))}
        </section>

        <section className="mt-7">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold tracking-tight">Your wallets</h2>
            <span className="text-xs text-muted-foreground">4 currencies</span>
          </div>
          <div className="no-scrollbar mt-3 flex gap-3 overflow-x-auto pb-1">
            {wallets.map((w) => (
              <div key={w.code} className="glass-tile min-w-[150px] shrink-0 bg-card p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-muted-foreground">{w.code}</span>
                  <span className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${w.primary ? toneCls.primary : "bg-secondary text-muted-foreground"}`}>{w.tag}</span>
                </div>
                <p className="mt-3 font-display text-2xl font-semibold tracking-tight">{w.amount}</p>
                <p className="mt-1 text-[11px] text-muted-foreground">{w.sub}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mt-6">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold tracking-tight">Locked savings</h2>
            <span className="text-xs text-muted-foreground">3 goals</span>
          </div>
          <div className="glass-tile mt-3 p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className={`grid size-8 place-items-center rounded-full ${toneCls.accent}`}><Icon d={icons.lock} /></span>
                <div>
                  <p className="text-sm font-medium">Nairobi trip</p>
                  <p className="text-[11px] text-muted-foreground">KSh 150,000 goal</p>
                </div>
              </div>
              <p className="font-display text-base font-semibold">KSh 96,500</p>
            </div>
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-secondary">
              <div className="h-full w-[64%] rounded-full bg-accent" />
            </div>
            <p className="mt-2 text-[11px] text-muted-foreground">64% funded · auto-lock on</p>
          </div>
        </section>

        <section className="mt-6">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold tracking-tight">Recent activity</h2>
            <span className="text-xs text-muted-foreground">See all</span>
          </div>
          <div className="mt-3 space-y-2">
            {activity.map((a) => (
              <div key={a.title} className="glass-tile flex items-center gap-3 p-3">
                <span className={`grid size-9 shrink-0 place-items-center rounded-full ${toneCls[a.tone as keyof typeof toneCls]}`}><Icon d={a.icon} /></span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{a.title}</p>
                  <p className="text-[11px] text-muted-foreground">{a.time}</p>
                </div>
                <div className="text-right">
                  <p className={`font-display text-sm font-semibold ${a.positive ? "text-primary" : ""}`}>{a.amount}</p>
                  <span className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-medium ${a.status === "Pending" ? toneCls.accent : toneCls.primary}`}>{a.status}</span>
                </div>
              </div>
            ))}
          </div>
        </section>
      </main>

      <nav className="fixed bottom-0 left-1/2 z-10 w-full max-w-md -translate-x-1/2 px-5 pb-5">
        <div className="flex items-center justify-between rounded-full bg-surface/90 px-6 py-2.5 ring-1 ring-border backdrop-blur-xl">
          {[
            ["Home", <path d="M3 10l7-6 7 6M5 9v7h10V9" />],
            ["Activity", <path d="M3 13l4-4 3 3 4-5 3 3" />],
            ["Cards", <><rect x="3" y="5" width="14" height="11" rx="2" /><path d="M3 9h14" /></>],
            ["Profile", <><circle cx="10" cy="7" r="3" /><path d="M4 16c0-3 3-5 6-5s6 2 6 5" /></>],
          ].map(([label, d], i) => (
            <button key={label as string} className={`flex flex-col items-center gap-1 ${i === 0 ? "text-primary" : "text-muted-foreground"}`}>
              <svg className="size-5" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">{d}</svg>
              <span className="text-[10px] font-medium">{label}</span>
            </button>
          ))}
        </div>
      </nav>
    </div>
  );
}
