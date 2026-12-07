import type { SupabaseClient } from "@supabase/supabase-js";

export type Period = "day" | "week" | "month" | "quarter" | "year";
export const PERIODS: [Period, string][] = [["day", "Daily"], ["week", "Weekly"], ["month", "Monthly"], ["quarter", "Quarterly"], ["year", "Annual"]];

const iso = (d: Date) => d.toISOString().slice(0, 10);
export function periodRange(p: Period, date: string): [string, string, string] {
  const d = new Date(date + "T00:00:00Z");
  const y = d.getUTCFullYear(), m = d.getUTCMonth();
  if (p === "day") return [date, date, date];
  if (p === "week") {
    const s = new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * 86400000);
    return [iso(s), iso(new Date(s.getTime() + 6 * 86400000)), `Week of ${iso(s)}`];
  }
  if (p === "month") return [iso(new Date(Date.UTC(y, m, 1))), iso(new Date(Date.UTC(y, m + 1, 0))), `${y}-${String(m + 1).padStart(2, "0")}`];
  if (p === "quarter") { const q = Math.floor(m / 3); return [iso(new Date(Date.UTC(y, q * 3, 1))), iso(new Date(Date.UTC(y, q * 3 + 3, 0))), `Q${q + 1} ${y}`]; }
  return [`${y}-01-01`, `${y}-12-31`, String(y)];
}

export async function buildReport(supabase: SupabaseClient, p: Period, date: string) {
  const [from, to, label] = periodRange(p, date);
  const end = `${to}T23:59:59Z`;
  const [done, outstanding, plans, goals, msDone, msOverdue, fin, cats, biz, bizTx, health, habitLogs, habits, learning, research] = await Promise.all([
    supabase.from("tasks").select("id, title, priority, completed_at, estimated_minutes, actual_minutes").eq("status", "done").gte("completed_at", `${from}T00:00:00Z`).lte("completed_at", end),
    supabase.from("tasks").select("id, title, priority, due_date").in("status", ["todo", "in_progress"]).lte("due_date", to).order("due_date"),
    supabase.from("daily_plans").select("plan_date, execution_score, evening_done_at, lesson").gte("plan_date", from).lte("plan_date", to).order("plan_date"),
    supabase.from("goal_progress").select("code, title, life_area, progress, computed_status, target_date").eq("level", "annual").order("sort_order"),
    supabase.from("milestones").select("title, completed_at").eq("status", "done").gte("completed_at", `${from}T00:00:00Z`).lte("completed_at", end),
    supabase.from("milestones").select("title, due_date").neq("status", "done").lt("due_date", to <= new Date().toISOString().slice(0, 10) ? to : new Date().toISOString().slice(0, 10)),
    supabase.from("fin_transactions").select("kind, amount, category_id").gte("txn_date", from).lte("txn_date", to),
    supabase.from("fin_categories").select("id, name"),
    supabase.from("businesses").select("id, name, ownership_pct, ownership_type").order("name"),
    supabase.from("biz_transactions").select("business_id, kind, amount, scope").gte("txn_date", from).lte("txn_date", to),
    supabase.from("health_logs").select("kind, value").gte("log_date", from).lte("log_date", to),
    supabase.from("habit_logs").select("habit_id").gte("log_date", from).lte("log_date", to),
    supabase.from("habits").select("id, name, period, target_per_period, kind").eq("is_active", true),
    supabase.from("learning_items").select("kind, title").eq("status", "completed").gte("completed_on", from).lte("completed_on", to),
    supabase.from("research_outputs").select("title, stage, submitted_on").gte("submitted_on", from).lte("submitted_on", to),
  ]);

  const scores = (plans.data ?? []).filter((x) => x.execution_score !== null).map((x) => Number(x.execution_score));
  const sum = (k: string) => (fin.data ?? []).filter((t) => t.kind === k).reduce((s, t) => s + Number(t.amount), 0);
  const finance = { income: sum("income"), expense: sum("expense"), debt: sum("debt_service"), savings: sum("savings"), investment: sum("investment") };
  const catName = new Map((cats.data ?? []).map((c) => [c.id, c.name]));
  const spendByCat = Object.entries((fin.data ?? []).filter((t) => t.kind === "expense").reduce<Record<string, number>>((m, t) => {
    const k = catName.get(t.category_id) ?? "Uncategorised"; m[k] = (m[k] ?? 0) + Number(t.amount); return m;
  }, {})).sort((a, b) => b[1] - a[1]);
  const businesses = (biz.data ?? []).map((b) => {
    const tx = (bizTx.data ?? []).filter((t) => t.business_id === b.id && t.scope === "company");
    const s = (ks: string[]) => tx.filter((t) => ks.includes(t.kind)).reduce((a, t) => a + Number(t.amount), 0);
    const revenue = s(["revenue"]), costs = s(["direct_cost", "operating_expense", "employee_payment"]);
    return { name: b.name, share: Number(b.ownership_pct), joint: b.ownership_type === "joint", revenue, costs, result: revenue - costs };
  });
  const days = Math.round((Date.parse(to) - Date.parse(from)) / 86400000) + 1;
  const habitRows = (habits.data ?? []).map((h) => {
    const n = (habitLogs.data ?? []).filter((l) => l.habit_id === h.id).length;
    const target = h.period === "day" ? days : h.period === "week" ? Math.round((Number(h.target_per_period ?? 1) * days) / 7) : Number(h.target_per_period ?? 1);
    return { name: h.name, done: n, target: h.kind === "boolean" ? target : days };
  });

  return {
    label, from, to, period: p,
    execution: {
      completed: done.data ?? [], outstanding: outstanding.data ?? [],
      avgScore: scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null,
      scores: plans.data ?? [], reviewsDone: (plans.data ?? []).filter((x) => x.evening_done_at).length, days,
    },
    goals: goals.data ?? [], milestonesDone: msDone.data ?? [], milestonesOverdue: msOverdue.data ?? [],
    finance, surplus: finance.income - finance.expense - finance.debt - finance.savings - finance.investment, spendByCat,
    businesses,
    health: { exercise: (health.data ?? []).filter((l) => l.kind === "exercise").length, habits: habitRows },
    learning: learning.data ?? [], research: research.data ?? [],
  };
}
export type Report = Awaited<ReturnType<typeof buildReport>>;
