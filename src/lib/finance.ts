import type { SupabaseClient } from "@supabase/supabase-js";

export type Txn = { id: string; txn_date: string; kind: string; amount: number; category_id: string | null; account_id: string | null;
  description: string | null; flow?: string | null; payment_method: string | null; from_business_id: string | null; debt_id: string | null; savings_goal_id: string | null; is_family_support: boolean };

export async function loadFinance(supabase: SupabaseClient, monthStart: string, monthEnd: string) {
  const threeMonthsAgo = new Date(Date.parse(monthStart + "T00:00:00Z"));
  threeMonthsAgo.setUTCMonth(threeMonthsAgo.getUTCMonth() - 3);
  const [acc, snaps, cats, tx, recent, debts, debtPays, savings, savingsTx, refs, assets, biz, imports] = await Promise.all([
    supabase.from("fin_accounts").select("*").eq("is_active", true).order("name"),
    supabase.from("fin_balance_snapshots").select("*").order("as_of", { ascending: false }),
    supabase.from("fin_categories").select("*").order("kind").order("name"),
    supabase.from("fin_transactions").select("*").gte("txn_date", monthStart).lte("txn_date", monthEnd).order("txn_date", { ascending: false }),
    supabase.from("fin_transactions").select("kind, amount, category_id, txn_date").gte("txn_date", threeMonthsAgo.toISOString().slice(0, 10)).lt("txn_date", monthStart),
    supabase.from("fin_debts").select("*").eq("is_active", true).order("lender"),
    supabase.from("fin_transactions").select("debt_id, amount, txn_date").not("debt_id", "is", null),
    supabase.from("fin_savings_goals").select("*").order("name"),
    supabase.from("fin_transactions").select("savings_goal_id, amount, txn_date").not("savings_goal_id", "is", null),
    supabase.from("fin_reference_figures").select("*"),
    supabase.from("fin_assets").select("*"),
    supabase.from("businesses").select("id, name").order("name"),
    supabase.from("fin_imports").select("*").order("imported_at", { ascending: false }).limit(10),
  ]);

  const transactions = (tx.data ?? []) as Txn[];
  const sum = (k: string) => transactions.filter((t) => t.kind === k).reduce((s, t) => s + Number(t.amount), 0);
  const month = { income: sum("income"), expense: sum("expense"), debt: sum("debt_service"), savings: sum("savings"), investment: sum("investment") };
  const surplus = month.income - month.expense - month.debt - month.savings - month.investment;

  // Latest balance per account (verified snapshots, plus net movement since).
  const accounts = (acc.data ?? []).map((a) => {
    const s = (snaps.data ?? []).find((x) => x.account_id === a.id);
    return { ...a, balance: s ? Number(s.balance) : null, as_of: s?.as_of ?? null, verified: s?.verified ?? false };
  });
  const cash = accounts.filter((a) => a.balance !== null && a.kind !== "investment").reduce((s, a) => s + Number(a.balance), 0);
  const investments = accounts.filter((a) => a.kind === "investment" && a.balance !== null).reduce((s, a) => s + Number(a.balance), 0);

  const debtList = (debts.data ?? []).map((d) => {
    const paid = (debtPays.data ?? []).filter((p) => p.debt_id === d.id && (!d.opening_balance_date || p.txn_date >= d.opening_balance_date))
      .reduce((s, p) => s + Number(p.amount), 0);
    const opening = d.opening_balance !== null ? Number(d.opening_balance) : null;
    return { ...d, paid, balance: opening !== null ? Math.max(0, opening - paid) : null };
  });
  const debtOpening = debtList.reduce((s, d) => s + (d.opening_balance ? Number(d.opening_balance) : 0), 0);
  const debtBalance = debtList.reduce((s, d) => s + (d.balance ?? 0), 0);
  const debtReductionPct = debtOpening ? ((debtOpening - debtBalance) / debtOpening) * 100 : null;

  // Essential spend: average of the last three full months, else this month.
  const catMap = new Map((cats.data ?? []).map((c) => [c.id, c]));
  const essentialRecent = (recent.data ?? []).filter((t) => (t.kind === "expense" || t.kind === "debt_service") && catMap.get(t.category_id ?? "")?.is_essential);
  const months = new Set(essentialRecent.map((t) => t.txn_date.slice(0, 7))).size;
  const essentialMonthly = months
    ? essentialRecent.reduce((s, t) => s + Number(t.amount), 0) / months
    : transactions.filter((t) => catMap.get(t.category_id ?? "")?.is_essential && t.kind !== "income").reduce((s, t) => s + Number(t.amount), 0) || null;

  const savingsGoals = (savings.data ?? []).map((g) => {
    const all = (savingsTx.data ?? []).filter((t) => t.savings_goal_id === g.id);
    return { ...g, saved: all.reduce((s, t) => s + Number(t.amount), 0),
      thisMonth: all.filter((t) => t.txn_date >= monthStart && t.txn_date <= monthEnd).reduce((s, t) => s + Number(t.amount), 0) };
  });
  const emergency = savingsGoals.find((g) => g.is_emergency_fund);
  const emergencyTarget = essentialMonthly ? essentialMonthly * 3 : null;
  const plannedAllocations = savingsGoals.reduce((s, g) => s + Number(g.planned_monthly ?? 0), 0);
  const assetTotal = (assets.data ?? []).filter((a) => a.basis !== "historical_reference").reduce((s, a) => s + Number(a.value), 0);
  const netWorth = cash + investments + assetTotal - debtBalance;
  const openingDone = accounts.some((a) => a.opening_verified) && debtList.every((d) => d.opening_balance !== null);

  // Spending by category with budgets
  const byCategory = (cats.data ?? []).filter((c) => c.kind === "expense").map((c) => ({
    ...c, spent: transactions.filter((t) => t.category_id === c.id).reduce((s, t) => s + Number(t.amount), 0),
  }));

  return { accounts, cash, investments, categories: cats.data ?? [], transactions, month, surplus, debtList, debtOpening, debtBalance,
    debtReductionPct, essentialMonthly, savingsGoals, emergency, emergencyTarget, plannedAllocations, refs: refs.data ?? [],
    netWorth, assetTotal, openingDone, byCategory, businesses: biz.data ?? [], imports: (imports.data ?? []) as { id: string; imported_at: string; file_name: string | null; rows_added: number; rows_updated: number; latest_txn_date: string | null }[] };
}
