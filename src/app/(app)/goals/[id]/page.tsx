import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireUser } from "@/lib/supabase/server";
import { LIFE_AREAS, STATUS_LABEL, type LifeArea, daysUntil, fmtDate, todayISO } from "@/lib/format";
import { PageHeader, ProgressBar, StatusBadge, Empty } from "@/components/ui";
import { MilestoneCheck } from "./MilestoneCheck";
import { addMilestone, setManualProgress, setStatus, updateMeasure } from "../actions";

export const dynamic = "force-dynamic";

export default async function GoalDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireUser();
  const today = todayISO();
  const [{ data: g }, { data: ms }, { data: log }, { data: tasks }] = await Promise.all([
    supabase.from("goal_progress").select("*").eq("id", id).maybeSingle(),
    supabase.from("milestones").select("*").eq("goal_id", id).order("due_date"),
    supabase.from("goal_progress_log").select("*").eq("goal_id", id).order("at", { ascending: false }).limit(20),
    supabase.from("tasks").select("id, title, status, due_date").eq("goal_id", id).order("due_date"),
  ]);
  if (!g) notFound();
  const area = LIFE_AREAS[g.life_area as LifeArea];

  return (
    <div className="space-y-6">
      <Link href="/goals" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:underline"><ArrowLeft className="h-4 w-4" /> My Goals</Link>
      <PageHeader title={`${g.code} · ${g.title}`} subtitle={area.label}>
        <StatusBadge status={g.computed_status} />
      </PageHeader>

      <div className="grid gap-6 lg:grid-cols-3">
        <section className="card lg:col-span-2">
          <p className="mb-4 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{g.description}</p>
          <div className="mb-1 flex justify-between text-sm">
            <span className="font-medium">Progress</span>
            <span className="tabular-nums">{Number(g.progress).toFixed(1)}%</span>
          </div>
          <ProgressBar value={Number(g.progress)} color={area.color} />
          <p className="mt-2 text-xs text-slate-500">
            {g.progress_mode === "milestones" && "Calculated from completed milestones. Completing a task does not complete the goal."}
            {g.progress_mode === "measure" && `Calculated from the measured value: ${g.current_value ?? 0} of ${g.target_value} ${g.measure_unit ?? ""} (baseline ${g.baseline_value ?? 0}).`}
            {g.progress_mode === "manual" && "Set manually. Every adjustment is recorded with its reason below."}
          </p>
          <dl className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
            <div><dt className="text-xs text-slate-500">Priority</dt><dd className="capitalize">{g.priority}</dd></div>
            <div><dt className="text-xs text-slate-500">Start</dt><dd>{fmtDate(g.start_date)}</dd></div>
            <div><dt className="text-xs text-slate-500">Target</dt><dd>{fmtDate(g.target_date)}</dd></div>
            <div><dt className="text-xs text-slate-500">Measure</dt><dd>{g.measure_unit ?? "Milestones"}</dd></div>
          </dl>
        </section>

        <section className="card space-y-5">
          <form action={setStatus} className="space-y-2">
            <input type="hidden" name="goal_id" value={g.id} />
            <label className="label" htmlFor="status">Status</label>
            <div className="flex gap-2">
              <select id="status" name="status" defaultValue={g.status} className="input">
                {Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
              <button className="btn-ghost border border-slate-200 dark:border-navy-700">Save</button>
            </div>
          </form>
          {g.progress_mode === "measure" && (
            <form action={updateMeasure} className="space-y-2">
              <input type="hidden" name="goal_id" value={g.id} />
              <label className="label" htmlFor="cv">Current value ({g.measure_unit})</label>
              <input id="cv" name="current_value" type="number" step="any" defaultValue={g.current_value ?? 0} className="input" />
              <input name="reason" placeholder="Note (optional)" className="input" />
              <button className="btn-primary w-full">Update value</button>
            </form>
          )}
          <form action={setManualProgress} className="space-y-2">
            <input type="hidden" name="goal_id" value={g.id} />
            <label className="label" htmlFor="mp">Manual progress adjustment (%)</label>
            <input id="mp" name="progress" type="number" min={0} max={100} step="1" defaultValue={Math.round(Number(g.progress))} className="input" />
            <textarea name="reason" required minLength={3} placeholder="Explanation (required)" className="input" rows={2} />
            <button className="btn-ghost w-full border border-slate-200 dark:border-navy-700">Adjust with explanation</button>
          </form>
        </section>
      </div>

      <section className="card">
        <h2 className="card-title mb-3">Milestones</h2>
        {ms?.length ? (
          <ul className="divide-y divide-slate-100 dark:divide-navy-800">
            {ms.map((m) => {
              const d = m.due_date ? daysUntil(m.due_date, today) : null;
              const late = m.status !== "done" && d !== null && d < 0;
              return (
                <li key={m.id} className="flex items-center gap-3 py-2.5">
                  <MilestoneCheck id={m.id} goalId={g.id} done={m.status === "done"} label={m.title} />
                  <span className={`flex-1 text-sm ${m.status === "done" ? "text-slate-400 line-through" : ""}`}>{m.title}</span>
                  <span className={`text-xs ${late ? "font-semibold text-red-600" : "text-slate-500"}`}>{fmtDate(m.due_date)}</span>
                </li>
              );
            })}
          </ul>
        ) : <Empty>No milestones yet.</Empty>}
        <form action={addMilestone} className="mt-4 flex flex-wrap gap-2">
          <input type="hidden" name="goal_id" value={g.id} />
          <input name="title" placeholder="New milestone" className="input min-w-48 flex-1" required />
          <input name="due_date" type="date" className="input w-auto" />
          <button className="btn-primary">Add</button>
        </form>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card">
          <h2 className="card-title mb-3">Related tasks</h2>
          {tasks?.length ? (
            <ul className="space-y-1 text-sm">{tasks.map((t) => <li key={t.id} className={t.status === "done" ? "line-through text-slate-400" : ""}>{t.title} <span className="text-xs text-slate-500">{fmtDate(t.due_date, "d MMM")}</span></li>)}</ul>
          ) : <Empty>No linked tasks yet. Tasks can be linked from the Daily Planner (Phase 2).</Empty>}
        </section>
        <section className="card">
          <h2 className="card-title mb-3">Review &amp; audit history</h2>
          {log?.length ? (
            <ul className="space-y-2 text-sm">
              {log.map((l) => (
                <li key={l.id} className="rounded-lg bg-slate-50 p-2 dark:bg-navy-950">
                  <div className="text-xs text-slate-500">{fmtDate(l.at, "d MMM yyyy, HH:mm")}</div>
                  <div>{l.reason}{l.new_progress !== null && ` (${Number(l.old_progress ?? 0).toFixed(0)}% → ${Number(l.new_progress).toFixed(0)}%)`}{l.new_value !== null && ` (value ${l.old_value ?? 0} → ${l.new_value})`}</div>
                </li>
              ))}
            </ul>
          ) : <Empty>No changes recorded yet.</Empty>}
        </section>
      </div>
    </div>
  );
}
