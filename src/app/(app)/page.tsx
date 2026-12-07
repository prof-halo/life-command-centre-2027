import Link from "next/link";
import { AlertTriangle, CalendarClock, CheckCircle2, Clock, Flag, TrendingUp } from "lucide-react";
import { requireUser } from "@/lib/supabase/server";
import { LIFE_AREAS, type LifeArea, daysUntil, fmtDate, fmtGHS, motivationFor, todayISO } from "@/lib/format";
import { BasisTag, Empty, ProgressBar, StatusBadge } from "@/components/ui";

export const dynamic = "force-dynamic";

type Goal = { id: string; code: string; title: string; life_area: LifeArea; progress: number; computed_status: string; target_date: string | null; next_milestone_date: string | null };

export default async function Dashboard() {
  const { supabase } = await requireUser();
  const today = todayISO();
  const monthStart = today.slice(0, 8) + "01";
  const horizon = new Date(Date.parse(today) + 60 * 86400000).toISOString().slice(0, 10);

  const [goalsQ, msQ, tasksQ, planQ, habitsQ, refQ, bizQ, bizTxQ, acctQ, finTxQ, plannedQ] = await Promise.all([
    supabase.from("goal_progress").select("id, code, title, life_area, progress, computed_status, target_date, next_milestone_date").eq("level", "annual").order("sort_order"),
    supabase.from("milestones").select("id, title, due_date, goal_id, goals(code)").neq("status", "done").lte("due_date", horizon).order("due_date").limit(8),
    supabase.from("tasks").select("id, title, due_date, priority, status").in("status", ["todo", "in_progress"]).lte("due_date", today).order("due_date"),
    supabase.from("daily_plans").select("priority_task_ids, evening_done_at, execution_score").eq("plan_date", today).maybeSingle(),
    supabase.from("habits").select("id, name, period, target_per_period, unit").eq("is_active", true),
    supabase.from("fin_reference_figures").select("label, amount, period"),
    supabase.from("businesses").select("id, name, ownership_pct, ownership_type, color").order("name"),
    supabase.from("biz_transactions").select("business_id, kind, amount, scope").gte("txn_date", monthStart),
    supabase.from("fin_accounts").select("id, opening_verified").eq("is_active", true),
    supabase.from("fin_transactions").select("kind, amount").gte("txn_date", monthStart),
    supabase.from("fin_savings_goals").select("planned_monthly"),
  ]);

  const goals = (goalsQ.data ?? []) as Goal[];
  const overall = goals.length ? goals.reduce((s, g) => s + Number(g.progress), 0) / goals.length : 0;
  const count = (s: string) => goals.filter((g) => g.computed_status === s).length;
  const inProgress = goals.filter((g) => ["in_progress", "on_track"].includes(g.computed_status)).length;

  const areas = (Object.keys(LIFE_AREAS) as LifeArea[]).map((a) => {
    const gs = goals.filter((g) => g.life_area === a);
    return { area: a, goals: gs.length, progress: gs.length ? gs.reduce((s, g) => s + Number(g.progress), 0) / gs.length : 0 };
  });

  const tasks = tasksQ.data ?? [];
  const dueToday = tasks.filter((t) => t.due_date === today);
  const overdue = tasks.filter((t) => t.due_date && t.due_date < today);
  const priorityIds: string[] = planQ.data?.priority_task_ids ?? [];
  const { data: priorities } = priorityIds.length
    ? await supabase.from("tasks").select("id, title, status").in("id", priorityIds)
    : { data: [] as { id: string; title: string; status: string }[] };

  // Personal finance (actuals only from recorded transactions)
  const fin = (k: string) => (finTxQ.data ?? []).filter((t) => t.kind === k).reduce((s, t) => s + Number(t.amount), 0);
  const income = fin("income");
  const spend = fin("expense") + fin("debt_service");
  const savings = fin("savings");
  const invest = fin("investment");
  const hasFinance = (finTxQ.data ?? []).length > 0;
  const verifiedAccounts = (acctQ.data ?? []).filter((a) => a.opening_verified).length;
  const plannedAllocations = (plannedQ.data ?? []).reduce((s, g) => s + Number(g.planned_monthly ?? 0), 0);

  const biz = (bizQ.data ?? []).map((b) => {
    const tx = (bizTxQ.data ?? []).filter((t) => t.business_id === b.id && t.scope === "company");
    const sum = (kinds: string[]) => tx.filter((t) => kinds.includes(t.kind)).reduce((s, t) => s + Number(t.amount), 0);
    const revenue = sum(["revenue"]);
    const costs = sum(["direct_cost", "operating_expense", "employee_payment"]);
    return { ...b, revenue, costs, profit: revenue - costs, records: tx.length };
  });

  // Performance alerts
  const alerts: { tone: "red" | "amber" | "blue"; text: string; href: string }[] = [];
  if (overdue.length) alerts.push({ tone: "red", text: `You have ${overdue.length} overdue task${overdue.length > 1 ? "s" : ""}.`, href: "/planner" });
  for (const m of msQ.data ?? []) {
    const d = daysUntil(m.due_date!, today);
    if (d < 0) alerts.push({ tone: "red", text: `Milestone overdue: ${m.title} (${fmtDate(m.due_date)}).`, href: `/goals/${m.goal_id}` });
    else if (d <= 14) alerts.push({ tone: "amber", text: `${m.title} is due in ${d} day${d === 1 ? "" : "s"}.`, href: `/goals/${m.goal_id}` });
  }
  goals.filter((g) => g.computed_status === "at_risk").forEach((g) => alerts.push({ tone: "amber", text: `${g.code} ${g.title} is at risk.`, href: `/goals/${g.id}` }));
  biz.filter((b) => b.records && b.profit < 0).forEach((b) => alerts.push({ tone: "red", text: `${b.name} has a negative result this month.`, href: "/business" }));
  if (verifiedAccounts === 0) alerts.push({ tone: "blue", text: "Financial opening-balance review not done yet (target 15 Jan 2027).", href: "/finance" });
  if (hasFinance && plannedAllocations > income - spend) alerts.push({ tone: "amber", text: `Planned savings (${fmtGHS(plannedAllocations)}) exceed this month's cash surplus.`, href: "/finance" });
  if (!planQ.data?.priority_task_ids?.length) alerts.push({ tone: "blue", text: "Choose today's three most important priorities.", href: "/planner" });

  const dayLine = fmtDate(new Date(), "EEEE, d MMMM yyyy");

  return (
    <div className="space-y-6">
      {/* A. Welcome */}
      <section className="overflow-hidden rounded-2xl bg-gradient-to-br from-navy-800 to-navy-950 p-6 text-white shadow-lg">
        <p className="text-sm text-navy-200">{dayLine} · Ghana time</p>
        <h1 className="mt-1 text-2xl font-bold sm:text-3xl">2027: The Year of Consolidation, Purposeful Growth and New Beginnings</h1>
        <p className="mt-1 text-sm font-semibold tracking-[0.2em] text-accent-400">FOCUS. BUILD. CONSOLIDATE. GROW.</p>
        <p className="mt-4 italic text-navy-100">“{motivationFor(today)}”</p>
        <div className="mt-5 rounded-xl bg-white/10 p-4">
          <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-navy-200">Today&apos;s three priorities</div>
          {priorities && priorities.length ? (
            <ol className="space-y-1">
              {priorities.map((p, i) => (
                <li key={p.id} className="flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-accent-500 text-xs font-bold text-navy-950">{i + 1}</span>
                  <span className={p.status === "done" ? "line-through opacity-70" : ""}>{p.title}</span>
                </li>
              ))}
            </ol>
          ) : (
            <Link href="/planner" className="text-sm text-accent-400 underline">Set your three priorities for today →</Link>
          )}
        </div>
      </section>

      {/* B. Annual progress */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Stat label="Overall 2027" value={`${overall.toFixed(0)}%`} icon={<TrendingUp className="h-4 w-4" />} highlight />
        <Stat label="Completed" value={count("completed")} icon={<CheckCircle2 className="h-4 w-4" />} />
        <Stat label="In progress" value={inProgress} icon={<Clock className="h-4 w-4" />} />
        <Stat label="At risk" value={count("at_risk")} icon={<AlertTriangle className="h-4 w-4" />} tone="amber" />
        <Stat label="Overdue" value={count("overdue")} icon={<Flag className="h-4 w-4" />} tone="red" />
        <Stat label="Goals" value={goals.length} icon={<CalendarClock className="h-4 w-4" />} />
      </section>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* C. Life areas */}
        <section className="card lg:col-span-2">
          <h2 className="card-title mb-4">Life performance overview</h2>
          <div className="space-y-4">
            {areas.map((a) => (
              <div key={a.area}>
                <div className="mb-1 flex justify-between text-sm">
                  <span className="font-medium">{LIFE_AREAS[a.area].label}</span>
                  <span className="tabular-nums text-slate-500">{a.progress.toFixed(0)}% · {a.goals} goal{a.goals === 1 ? "" : "s"}</span>
                </div>
                <ProgressBar value={a.progress} color={LIFE_AREAS[a.area].color} />
              </div>
            ))}
          </div>
        </section>

        {/* G. Alerts */}
        <section className="card">
          <h2 className="card-title mb-3">Performance alerts</h2>
          {alerts.length ? (
            <ul className="space-y-2">
              {alerts.slice(0, 8).map((a, i) => (
                <li key={i}>
                  <Link href={a.href} className={`block rounded-xl border-l-4 px-3 py-2 text-sm ${
                    a.tone === "red" ? "border-red-500 bg-red-50 dark:bg-red-950/40"
                    : a.tone === "amber" ? "border-amber-500 bg-amber-50 dark:bg-amber-950/40"
                    : "border-navy-400 bg-navy-50 dark:bg-navy-800/60"}`}>{a.text}</Link>
                </li>
              ))}
            </ul>
          ) : <Empty>No alerts. Keep going.</Empty>}
        </section>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* D. Today */}
        <section className="card">
          <h2 className="card-title mb-3">Today&apos;s activities</h2>
          <div className="mb-3 flex gap-4 text-sm">
            <span><b className="tabular-nums">{dueToday.length}</b> due today</span>
            <span className="text-red-600"><b className="tabular-nums">{overdue.length}</b> overdue</span>
            <span><b className="tabular-nums">{(habitsQ.data ?? []).length}</b> habits</span>
          </div>
          {tasks.length ? (
            <ul className="divide-y divide-slate-100 dark:divide-navy-800">
              {tasks.slice(0, 6).map((t) => (
                <li key={t.id} className="flex justify-between py-2 text-sm">
                  <span>{t.title}</span>
                  <span className={t.due_date! < today ? "text-red-600" : "text-slate-500"}>{t.due_date === today ? "Today" : fmtDate(t.due_date, "d MMM")}</span>
                </li>
              ))}
            </ul>
          ) : <Empty>No tasks due. Add tasks in the Daily Planner.</Empty>}
        </section>

        {/* Upcoming milestones */}
        <section className="card">
          <h2 className="card-title mb-3">Upcoming milestones</h2>
          {(msQ.data ?? []).length ? (
            <ul className="divide-y divide-slate-100 dark:divide-navy-800">
              {(msQ.data ?? []).map((m) => {
                const d = daysUntil(m.due_date!, today);
                return (
                  <li key={m.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                    <Link href={`/goals/${m.goal_id}`} className="hover:underline">
                      <span className="mr-2 text-xs font-semibold text-slate-400">{(m.goals as unknown as { code: string } | null)?.code}</span>{m.title}
                    </Link>
                    <span className={`whitespace-nowrap ${d < 0 ? "text-red-600" : d <= 14 ? "text-amber-600" : "text-slate-500"}`}>{fmtDate(m.due_date, "d MMM")}</span>
                  </li>
                );
              })}
            </ul>
          ) : <Empty>No milestones in the next 60 days.</Empty>}
        </section>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* E. Finance */}
        <section className="card">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="card-title">Financial snapshot · this month</h2>
            {hasFinance ? <BasisTag basis="actual" /> : <BasisTag basis="historical_reference" />}
          </div>
          {hasFinance ? (
            <dl className="grid grid-cols-2 gap-3 text-sm">
              <Money label="Income" v={income} /><Money label="Expenditure" v={spend} />
              <Money label="Savings" v={savings} /><Money label="Investments" v={invest} />
              <Money label="Surplus" v={income - spend - savings - invest} />
              <Money label="Planned allocations" v={plannedAllocations} tag="planned" />
            </dl>
          ) : (
            <>
              <p className="mb-3 text-sm text-slate-500">No 2027 transactions recorded yet. These August 2026 averages are for reference only and are not current balances.</p>
              <dl className="grid grid-cols-2 gap-3 text-sm">
                {(refQ.data ?? []).map((r) => <Money key={r.label} label={r.label} v={Number(r.amount)} muted />)}
              </dl>
            </>
          )}
        </section>

        {/* F. Business */}
        <section className="card">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="card-title">Business snapshot · this month</h2>
            <BasisTag basis="actual" />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {biz.map((b) => (
              <div key={b.id} className="rounded-xl border border-slate-200 p-3 dark:border-navy-800" style={{ borderLeft: `4px solid ${b.color}` }}>
                <div className="flex items-center justify-between">
                  <span className="font-semibold">{b.name}</span>
                  <span className="text-xs text-slate-500">{b.ownership_type === "joint" ? `${b.ownership_pct}% share` : "Sole"}</span>
                </div>
                {b.records ? (
                  <dl className="mt-2 grid grid-cols-3 gap-1 text-xs">
                    <div><dt className="text-slate-500">Revenue</dt><dd className="tabular-nums">{fmtGHS(b.revenue)}</dd></div>
                    <div><dt className="text-slate-500">Costs</dt><dd className="tabular-nums">{fmtGHS(b.costs)}</dd></div>
                    <div><dt className="text-slate-500">Result</dt><dd className={`tabular-nums font-semibold ${b.profit < 0 ? "text-red-600" : "text-emerald-600"}`}>{fmtGHS(b.profit)}</dd></div>
                  </dl>
                ) : <p className="mt-2 text-xs text-slate-500">No records this month.</p>}
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Goals quick list */}
      <section className="card">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="card-title">2027 goals</h2>
          <Link href="/goals" className="text-sm text-navy-600 hover:underline dark:text-accent-400">View all →</Link>
        </div>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {goals.map((g) => (
            <li key={g.id}>
              <Link href={`/goals/${g.id}`} className="block rounded-xl border border-slate-200 p-3 hover:border-navy-300 dark:border-navy-800">
                <div className="mb-1 flex items-start justify-between gap-2">
                  <span className="text-sm font-medium"><span className="mr-1 text-slate-400">{g.code}</span>{g.title}</span>
                  <StatusBadge status={g.computed_status} />
                </div>
                <ProgressBar value={Number(g.progress)} color={LIFE_AREAS[g.life_area].color} />
                <div className="mt-1 text-xs text-slate-500">{Number(g.progress).toFixed(0)}% · due {fmtDate(g.target_date, "d MMM")}</div>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function Stat({ label, value, icon, tone, highlight }: { label: string; value: React.ReactNode; icon: React.ReactNode; tone?: "red" | "amber"; highlight?: boolean }) {
  return (
    <div className={`card !p-4 ${highlight ? "!bg-accent-500 !border-accent-500 text-navy-950" : ""}`}>
      <div className={`flex items-center gap-1.5 text-xs font-medium ${highlight ? "text-navy-900" : "text-slate-500"}`}>{icon}{label}</div>
      <div className={`mt-1 text-2xl font-bold tabular-nums ${tone === "red" && value ? "text-red-600" : tone === "amber" && value ? "text-amber-600" : ""}`}>{value}</div>
    </div>
  );
}

function Money({ label, v, muted, tag }: { label: string; v: number; muted?: boolean; tag?: "planned" }) {
  return (
    <div>
      <dt className="text-xs text-slate-500">{label}{tag && <span className="ml-1 text-blue-600">(planned)</span>}</dt>
      <dd className={`tabular-nums font-semibold ${muted ? "text-slate-400" : ""}`}>{fmtGHS(v)}</dd>
    </div>
  );
}
