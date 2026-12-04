export type LedgerPosting = {
  currency: string;
  side: "debit" | "credit";
  amount: number;
};

export function isBalancedByCurrency(entries: readonly LedgerPosting[]): boolean {
  if (entries.length < 2) return false;
  const balances = new Map<string, { count: number; delta: number }>();
  for (const entry of entries) {
    if (!entry.currency || !Number.isFinite(entry.amount) || entry.amount <= 0) return false;
    const balance = balances.get(entry.currency) ?? { count: 0, delta: 0 };
    balance.count += 1;
    balance.delta += entry.side === "debit" ? entry.amount : -entry.amount;
    balances.set(entry.currency, balance);
  }
  return [...balances.values()].every((balance) => balance.count >= 2 && Math.round(balance.delta * 100) === 0);
}