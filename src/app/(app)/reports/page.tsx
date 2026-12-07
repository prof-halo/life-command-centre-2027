import Link from "next/link";
import clsx from "clsx";
import { requireUser } from "@/lib/supabase/server";
import { LIFE_AREAS, type LifeArea, fmtDate, fmtGHS, todayISO } from "@/lib/format";
import { buildReport, PERIODS, periodRange, type Period } from "@/lib/reports";
import { BasisTag, Empty, PageHeader, ProgressBar, StatusBadge } from "@/components/ui";
import { PrintButton } from "./PrintButton";

export const dynamic = "force-dynamic";
export const metadata = { title: "Reports & Analytics" };

function shift(p: Period, date: string, dir: number) {
  const d = new Date(date + "T00:00:00Z");
  if (p === "day") d.setUTCDate(d.getUTCDate() + dir);
  if (p === "week") d.setUTCDate(d.getUTCDate() + 7 * dir);
  if (p === "month") d.setUTCMonth(d.getUTCMonth() + dir, 1);
  if (p === "quarter") d.setUTCMonth(d.getUTCMonth() + 3 * dir, 1);
  if (p === "year") d.setUTCFullYear(d.getUTCFullYear() + dir, 0, 1);
  return d.toISOString().slice(0, 10);
}

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ p?: string; d?: string }> }) {
  const sp = await searchParams;
  const p = (PERIODS.some(([k]) => k === sp.p) ? sp.p : "week") as Period;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(sp.d ?? "") ? sp.d! : todayISO();
  const { supabase } = await requireUser();
  const r = await buildReport(supabase, p, date);
  const [from, to] = periodRange(p, date);
  const href = (pp: Period, d: string) => `/reports?p=${pp}&d=${d}`;
  const exportHref = (f: string) => `/reports/export?p=${p}&d=${date}&format=${f}`;
  const onTrack = r.goals.filter((g) => ["on_track", "in_progress", "completed"].includes(g.computed_status)).length;

  return (
    <div className="space-y-6 print:space-y-4">
      <PageHeader title="Reports & Analytics" subtitle={`${PERIODS.find(([k]) => k === p)![1]} report · ${fmtDate(from)}${from !== to ? ` – ${fmtDate(to)}` : ""}`}>
        <div className="flex flex-wrap gap-2 print:hidden">
          <a href={exportHref("xlsx")} className="btn-ghost border border-slate-200 dark:border-navy-700">Excel</a>
          <a href={exportHref("csv")} className="btn-ghost border border-slate-200 dark:border-navy-700">CSV</a>
          <PrintButton />
        </div>
      </PageHeader>

      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div className="flex rounded-xl border border-slate-200 p-0.5 dark:border-navy-700">
          {PERIODS.map(([k, l]) => <Link key={k} href={href(k, date)} className={clsx("rounded-lg px-3 py-1.5 text-sm", k === p ? "bg-navy-700 text-white" : "text-slate-600 dark:text-slate-300")}>{l}</Link>)}
        </div>
        <div className="flex items-center gap-1 text-sm">
          <Link href={href(p, shift(p, date, -1))} className="btn-ghost !px-2 !py-1">‹ Previous</Link>
          <Link href={href(p, todayISO())} className="btn-ghost !px-2 !py-1">Current</Link>
          <Link href={href(p, shift(p, date, 1))} className="btn-ghost !px-2 !py-1">Next ›</Link>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Tasks completed" v={String(r.execution.completed.length)} />
        <Kpi label="Tasks outstanding" v={String(r.execution.outstanding.length)} tone={r.execution.outstanding.length ? "amber" : undefined} />
        <Kpi label="Avg execution score" v={r.execution.avgScore === null ? "—" : `${r.execution.avgScore}%`} />
        <Kpi label="Evening reviews" v={`${r.execution.reviewsDone}/${r.execution.days}`} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card break-inside-avoid">
          <h2 className="card-title mb-3">Goals · {onTrack} of {r.goals.length} progressing</h2>
          <ul className="space-y-3">
            {r.goals.map((g) => (
              <li key={g.code}>
                <div className="mb-1 flex justify-between gap-2 text-sm"><span><span className="text-slate-400">{g.code}</span> {g.title}</span><StatusBadge status={g.computed_status} /></div>
                <ProgressBar value={Number(g.progress)} color={LIFE_AREAS[g.life_area as LifeArea].color} />
              </li>
            ))}
          </ul>
          <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
            <div><div className="text-xs text-slate-500">Milestones completed</div>{r.milestonesDone.length ? r.milestonesDone.map((m) => <div key={m.title}>✓ {m.title}</div>) : <div className="text-slate-400">None</div>}</div>
            <div><div className="text-xs text-slate-500">Milestones overdue</div>{r.milestonesOverdue.length ? r.milestonesOverdue.map((m) => <div key={m.title} className="text-red-600">{m.title}</div>) : <div className="text-slate-400">None</div>}</div>
          </div>
        </section>

        <section className="card break-inside-avoid">
          <h2 className="card-title mb-3">Execution</h2>
          {r.execution.scores.length > 1 && (
            <div className="mb-4 flex h-24 items-end gap-1" aria-label="Daily execution scores">
              {r.execution.scores.map((s) => (
                <div key={s.plan_date} className="flex-1" title={`${s.plan_date}: ${s.execution_score ?? "—"}%`}>
                  <div className="rounded-t bg-accent-500" style={{ height: `${Number(s.execution_score ?? 0)}%`, minHeight: 2 }} />
                </div>
              ))}
            </div>
          )}
          <div className="text-xs text-slate-500">Completed</div>
          {r.execution.completed.length ? <ul className="mb-3 text-sm">{r.execution.completed.slice(0, 12).map((t) => <li key={t.id}>✓ {t.title}</li>)}</ul> : <div className="mb-3 text-sm text-slate-400">None</div>}
          <div className="text-xs text-slate-500">Outstanding</div>
          {r.execution.outstanding.length ? <ul className="text-sm">{r.execution.outstanding.slice(0, 12).map((t) => <li key={t.id}>{t.title} <span className="text-xs text-slate-500">{fmtDate(t.due_date, "d MMM")}</span></li>)}</ul> : <div className="text-sm text-slate-400">None</div>}
        </section>

        <section className="card break-inside-avoid">
          <div className="mb-3 flex items-center justify-between"><h2 className="card-title">Personal finance</h2><BasisTag basis="actual" /></div>
          <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
            {([["Income", r.finance.income], ["Expenditure", r.finance.expense], ["Debt service", r.finance.debt], ["Savings", r.finance.savings], ["Investments", r.finance.investment], ["Surplus", r.surplus]] as const).map(([l, v]) => (
              <div key={l}><dt className="text-xs text-slate-500">{l}</dt><dd className={clsx("font-semibold tabular-nums", l === "Surplus" && v < 0 && "text-red-600")}>{fmtGHS(v)}</dd></div>
            ))}
          </dl>
          {r.spendByCat.length > 0 && (
            <div className="mt-4 space-y-1 text-sm">
              <div className="text-xs text-slate-500">Top spending</div>
              {r.spendByCat.slice(0, 6).map(([c, v]) => <div key={c} className="flex justify-between"><span>{c}</span><span className="tabular-nums">{fmtGHS(v)}</span></div>)}
            </div>
          )}
        </section>

        <section className="card break-inside-avoid">
          <div className="mb-3 flex items-center justify-between"><h2 className="card-title">Businesses</h2><BasisTag basis="actual" /></div>
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-slate-500"><tr><th className="py-1">Business</th><th className="text-right">Revenue</th><th className="text-right">Costs</th><th className="text-right">Result</th></tr></thead>
            <tbody>
              {r.businesses.map((b) => (
                <tr key={b.name} className="border-t border-slate-100 dark:border-navy-800">
                  <td className="py-1.5">{b.name}{b.joint && <span className="text-xs text-slate-500"> (company; my {b.share}% = {fmtGHS((b.result * b.share) / 100)})</span>}</td>
                  <td className="text-right tabular-nums">{fmtGHS(b.revenue)}</td><td className="text-right tabular-nums">{fmtGHS(b.costs)}</td>
                  <td className={clsx("text-right font-semibold tabular-nums", b.result < 0 ? "text-red-600" : "text-emerald-600")}>{fmtGHS(b.result)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="card break-inside-avoid">
          <h2 className="card-title mb-3">Health, habits &amp; learning</h2>
          <div className="mb-3 text-sm">Exercise sessions: <b>{r.health.exercise}</b></div>
          <ul className="space-y-2 text-sm">
            {r.health.habits.map((h) => <li key={h.name}><div className="flex justify-between"><span>{h.name}</span><span className="text-xs text-slate-500">{h.done}/{h.target}</span></div><ProgressBar value={h.target ? (h.done / h.target) * 100 : 0} color="#0d9488" /></li>)}
          </ul>
          <div className="mt-3 text-sm">{r.learning.length ? r.learning.map((l) => <div key={l.title}>📘 {l.title} <span className="text-xs text-slate-500">{l.kind}</span></div>) : <span className="text-slate-400">No books or courses completed in this period.</span>}</div>
        </section>

        <section className="card break-inside-avoid">
          <h2 className="card-title mb-3">Research submissions</h2>
          {r.research.length ? r.research.map((x) => <div key={x.title} className="text-sm">{x.title} <span className="text-xs text-slate-500">submitted {fmtDate(x.submitted_on)}</span></div>) : <Empty>No submissions in this period.</Empty>}
        </section>
      </div>
    </div>
  );
}

function Kpi({ label, v, tone }: { label: string; v: string; tone?: "amber" }) {
  return <div className="card !p-4"><div className="text-xs text-slate-500">{label}</div><div className={clsx("mt-1 text-2xl font-bold tabular-nums", tone === "amber" && "text-amber-600")}>{v}</div></div>;
}
