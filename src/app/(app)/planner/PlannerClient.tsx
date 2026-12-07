"use client";
import { useMemo, useState, useTransition } from "react";
import { Star, ArrowRightCircle, Trash2, Sun, Moon, Plus, Repeat } from "lucide-react";
import clsx from "clsx";
import { completeTask, createTask, deleteTask, rescheduleTask, saveEveningReview, setPriorities } from "./actions";
import { fmtDate, LIFE_AREAS } from "@/lib/format";
import { executionScore } from "@/lib/score";

export type Task = {
  id: string; title: string; notes: string | null; priority: string; status: string; due_date: string | null; due_time: string | null;
  category: string | null; goal_id: string | null; project_id: string | null; parent_task_id: string | null;
  estimated_minutes: number | null; actual_minutes: number | null; recurrence: string | null; rescheduled_count: number;
};
type Plan = { priority_task_ids: string[]; accomplished: string | null; unfinished: string | null; why_unfinished: string | null;
  move_to_tomorrow: string | null; lesson: string | null; evening_done_at: string | null; execution_score: number | null } | null;

const PRIORITY_STYLE: Record<string, string> = {
  critical: "text-red-600", high: "text-accent-600", medium: "text-navy-500", low: "text-slate-400",
};

export function PlannerClient({ today, tasks, upcoming, plan, goals, projects, events, deadlines }: {
  today: string; tasks: Task[]; upcoming: Task[]; plan: Plan;
  goals: { id: string; code: string; title: string }[]; projects: { id: string; name: string }[];
  events: { id: string; title: string; starts_at: string; all_day: boolean }[];
  deadlines: { id: string; title: string; due_date: string }[];
}) {
  const [pending, start] = useTransition();
  const [prio, setPrio] = useState<string[]>(plan?.priority_task_ids ?? []);
  const [showForm, setShowForm] = useState(false);
  const tomorrow = new Date(Date.parse(today + "T00:00:00Z") + 86400000).toISOString().slice(0, 10);

  const top = tasks.filter((t) => !t.parent_task_id);
  const subs = (id: string) => tasks.filter((t) => t.parent_task_id === id);
  const overdue = top.filter((t) => t.due_date! < today && t.status !== "done");
  const todayList = top.filter((t) => t.due_date === today || t.status === "done");
  const score = useMemo(() => executionScore(top.filter((t) => t.due_date === today || prio.includes(t.id) || t.status === "done"), prio), [top, prio, today]);

  function togglePrio(id: string) {
    const next = prio.includes(id) ? prio.filter((p) => p !== id) : prio.length < 3 ? [...prio, id] : prio;
    setPrio(next);
    start(() => setPriorities(next));
  }

  const row = (t: Task, depth = 0) => (
    <li key={t.id}>
      <div className={clsx("flex items-center gap-2 py-2", depth && "pl-7")}>
        <input type="checkbox" checked={t.status === "done"} disabled={pending} aria-label={`Complete ${t.title}`}
          onChange={(e) => start(() => completeTask(t.id, e.target.checked))} className="h-5 w-5 shrink-0 rounded accent-orange-500" />
        <div className="min-w-0 flex-1">
          <div className={clsx("text-sm", t.status === "done" && "text-slate-400 line-through")}>
            {t.title}
            {t.recurrence && <Repeat className="ml-1 inline h-3 w-3 text-slate-400" aria-label="Recurring" />}
          </div>
          <div className="flex flex-wrap gap-x-2 text-xs text-slate-500">
            <span className={PRIORITY_STYLE[t.priority]}>{t.priority}</span>
            {t.due_date && t.due_date < today && t.status !== "done" && <span className="text-red-600">due {fmtDate(t.due_date, "d MMM")}</span>}
            {t.due_time && <span>{t.due_time.slice(0, 5)}</span>}
            {t.estimated_minutes && <span>~{t.estimated_minutes} min</span>}
            {t.category && <span>{LIFE_AREAS[t.category as keyof typeof LIFE_AREAS]?.short}</span>}
            {t.goal_id && <span>{goals.find((g) => g.id === t.goal_id)?.code}</span>}
            {t.rescheduled_count > 1 && <span className="text-amber-600">moved {t.rescheduled_count}×</span>}
          </div>
        </div>
        {!depth && t.status !== "done" && (
          <>
            <button onClick={() => togglePrio(t.id)} aria-label="Mark as one of today's three priorities" title="Top 3 priority"
              className={clsx("rounded p-1", prio.includes(t.id) ? "text-accent-500" : "text-slate-300 hover:text-accent-400")}>
              <Star className="h-5 w-5" fill={prio.includes(t.id) ? "currentColor" : "none"} />
            </button>
            <button onClick={() => start(() => rescheduleTask(t.id, tomorrow))} aria-label="Move to tomorrow" title="Move to tomorrow" className="rounded p-1 text-slate-400 hover:text-navy-600">
              <ArrowRightCircle className="h-5 w-5" />
            </button>
          </>
        )}
        <button onClick={() => start(() => deleteTask(t.id))} aria-label="Cancel task" title="Cancel" className="rounded p-1 text-slate-300 hover:text-red-500">
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
      {subs(t.id).length > 0 && <ul>{subs(t.id).map((s) => row(s, 1))}</ul>}
    </li>
  );

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="space-y-6 lg:col-span-2">
        {/* Morning planning */}
        <section className="card">
          <h2 className="card-title mb-3 flex items-center gap-2"><Sun className="h-4 w-4 text-accent-500" />Morning planning</h2>
          <div className="mb-3 text-sm">
            <b>Today&apos;s three priorities</b> <span className="text-slate-500">(tap ☆ on a task)</span>
            <ol className="mt-2 space-y-1">
              {[0, 1, 2].map((i) => {
                const t = tasks.find((x) => x.id === prio[i]);
                return (
                  <li key={i} className="flex items-center gap-2">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-accent-500 text-xs font-bold text-navy-950">{i + 1}</span>
                    <span className={clsx(!t && "text-slate-400", t?.status === "done" && "line-through")}>{t?.title ?? "Not chosen yet"}</span>
                  </li>
                );
              })}
            </ol>
          </div>
          <div className="grid gap-4 text-sm sm:grid-cols-2">
            <div>
              <div className="mb-1 font-semibold">Today&apos;s schedule</div>
              {events.length ? events.map((e) => <div key={e.id}>{e.all_day ? "All day" : fmtDate(e.starts_at, "HH:mm")} · {e.title}</div>) : <div className="text-slate-500">No appointments.</div>}
            </div>
            <div>
              <div className="mb-1 font-semibold">Deadlines this week</div>
              {deadlines.length ? deadlines.map((d) => <div key={d.id}>{fmtDate(d.due_date, "EEE d MMM")} · {d.title}</div>) : <div className="text-slate-500">None.</div>}
            </div>
          </div>
        </section>

        {/* Tasks */}
        <section className="card">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="card-title">Tasks</h2>
            <button className="btn-primary !py-1.5" onClick={() => setShowForm((s) => !s)}><Plus className="h-4 w-4" />New task</button>
          </div>
          {showForm && (
            <form action={(fd) => { start(() => createTask(fd)); setShowForm(false); }} className="mb-4 grid gap-2 rounded-xl bg-slate-50 p-3 sm:grid-cols-2 dark:bg-navy-950">
              <input name="title" required placeholder="What needs doing?" className="input sm:col-span-2" autoFocus />
              <input name="due_date" type="date" defaultValue={today} className="input" aria-label="Due date" />
              <input name="due_time" type="time" className="input" aria-label="Due time" />
              <select name="priority" defaultValue="medium" className="input" aria-label="Priority">
                <option value="critical">Critical</option><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option>
              </select>
              <select name="category" className="input" aria-label="Life area" defaultValue="">
                <option value="">Life area…</option>
                {Object.entries(LIFE_AREAS).map(([k, v]) => <option key={k} value={k}>{v.short}</option>)}
              </select>
              <select name="goal_id" className="input" aria-label="Link to goal" defaultValue="">
                <option value="">Link to goal…</option>
                {goals.map((g) => <option key={g.id} value={g.id}>{g.code} {g.title}</option>)}
              </select>
              <select name="project_id" className="input" aria-label="Link to project" defaultValue="">
                <option value="">Link to project…</option>
                {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
              <select name="parent_task_id" className="input" aria-label="Subtask of" defaultValue="">
                <option value="">Subtask of…</option>
                {top.filter((t) => t.status !== "done").map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
              </select>
              <select name="recurrence" className="input" aria-label="Repeat" defaultValue="">
                <option value="">Does not repeat</option>
                <option value="FREQ=DAILY">Daily</option><option value="FREQ=WEEKLY">Weekly</option><option value="FREQ=MONTHLY">Monthly</option>
              </select>
              <input name="estimated_minutes" type="number" min={5} step={5} placeholder="Estimated minutes" className="input" />
              <textarea name="notes" placeholder="Notes" className="input sm:col-span-2" rows={2} />
              <button className="btn-primary sm:col-span-2">Add task</button>
            </form>
          )}
          {overdue.length > 0 && (
            <>
              <div className="mt-2 text-xs font-semibold uppercase text-red-600">Overdue ({overdue.length})</div>
              <ul className="divide-y divide-slate-100 dark:divide-navy-800">{overdue.map((t) => row(t))}</ul>
            </>
          )}
          <div className="mt-3 text-xs font-semibold uppercase text-slate-500">Today</div>
          {todayList.length ? <ul className="divide-y divide-slate-100 dark:divide-navy-800">{todayList.map((t) => row(t))}</ul>
            : <p className="py-3 text-sm text-slate-500">Nothing scheduled for today.</p>}
          {upcoming.length > 0 && (
            <>
              <div className="mt-4 text-xs font-semibold uppercase text-slate-500">Next 7 days</div>
              <ul className="text-sm text-slate-600 dark:text-slate-300">
                {upcoming.map((t) => <li key={t.id} className="flex justify-between py-1"><span>{t.title}</span><span className="text-xs text-slate-500">{fmtDate(t.due_date, "EEE d MMM")}</span></li>)}
              </ul>
            </>
          )}
        </section>
      </div>

      <div className="space-y-6">
        <section className="card text-center">
          <h2 className="card-title mb-2">Execution score</h2>
          <div className="text-5xl font-bold tabular-nums text-navy-800 dark:text-accent-400">{score ?? "—"}{score !== null && <span className="text-2xl">%</span>}</div>
          <p className="mt-2 text-xs text-slate-500">Weighted completion of today&apos;s work. Your three priorities count triple. Adding tasks never raises it on its own.</p>
        </section>

        <section className="card">
          <h2 className="card-title mb-3 flex items-center gap-2"><Moon className="h-4 w-4 text-navy-500" />Evening review</h2>
          {plan?.evening_done_at && <p className="mb-2 text-xs text-emerald-600">Completed at {fmtDate(plan.evening_done_at, "HH:mm")}</p>}
          <form action={(fd) => start(() => saveEveningReview(fd))} className="space-y-2 text-sm">
            {([
              ["accomplished", "What did I accomplish?"],
              ["unfinished", "What remains unfinished?"],
              ["why_unfinished", "Why did I not complete it?"],
              ["move_to_tomorrow", "What should move to tomorrow?"],
              ["lesson", "Most important lesson from today"],
            ] as const).map(([k, label]) => (
              <div key={k}>
                <label className="label" htmlFor={k}>{label}</label>
                <textarea id={k} name={k} rows={2} className="input" defaultValue={plan?.[k] ?? ""} />
              </div>
            ))}
            <label className="flex items-center gap-2"><input type="checkbox" name="carry_over" className="accent-orange-500" />Move all unfinished tasks to tomorrow</label>
            <button className="btn-primary w-full" disabled={pending}>Save review</button>
          </form>
        </section>
      </div>
    </div>
  );
}
