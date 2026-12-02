import { Link } from "@tanstack/react-router";
import { Activity, Home, ShieldCheck, UserRound } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import type { ReactNode } from "react";
import { InstallAppButton } from "./install-app-button";
import { isCurrentUserAdmin } from "@/lib/partner-admin.functions";

export function KitePayShell({ children, title, subtitle }: { children: ReactNode; title?: string; subtitle?: string }) {
  const checkAdmin = useServerFn(isCurrentUserAdmin);
  const { data: role } = useQuery({ queryKey: ["current-user-admin"], queryFn: () => checkAdmin() });
  const navigation = [
    { to: "/", label: "Home", icon: Home },
    { to: "/activity", label: "Activity", icon: Activity },
    { to: "/profile", label: "Profile", icon: UserRound },
    ...(role?.isAdmin ? [{ to: "/admin/partners", label: "Admin", icon: ShieldCheck }] : []),
  ];
  return <div className="min-h-screen bg-background text-foreground">
    <main className="mx-auto min-h-screen w-full max-w-5xl px-4 pb-28 pt-5 sm:px-6 lg:pb-10">
      <header className="mb-7 flex items-center justify-between">
        <Link to="/" className="flex items-center gap-2.5"><span className="grid size-10 place-items-center rounded-lg bg-primary font-display text-base font-bold text-primary-foreground">K</span><span><strong className="block font-display text-lg">KitePay</strong><span className="block text-xs text-muted-foreground">Multi-currency wallet</span></span></Link>
        <InstallAppButton />
      </header>
      {title && <div className="mb-6"><h1 className="font-display text-2xl font-semibold">{title}</h1>{subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}</div>}
      {children}
    </main>
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface/95 backdrop-blur-xl lg:sticky lg:bottom-0 lg:mx-auto lg:max-w-md lg:rounded-t-lg lg:border-x">
      <div className="mx-auto flex h-16 max-w-md items-center justify-around">
        {navigation.map(({ to, label, icon: NavIcon }) => <Link key={to} to={to} activeOptions={{ exact: to === "/" }} activeProps={{ className: "text-primary" }} inactiveProps={{ className: "text-muted-foreground" }} className="flex min-w-16 flex-col items-center gap-1 text-[11px] font-medium"><NavIcon className="size-5" />{label}</Link>)}
      </div>
    </nav>
  </div>;
}
