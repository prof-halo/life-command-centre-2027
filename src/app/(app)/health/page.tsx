import { requireUser } from "@/lib/supabase/server";
import { fmtDate, todayISO } from "@/lib/format";
import { Empty, PageHeader, ProgressBar } from "@/components/ui";
import { HabitCell } from "./HabitCell";
import { addHabit, addHealthLog, addLearning, updateLearning } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Health & Habits" };

const add = (s: string, n: number) => new Date(Date.parse(s + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);

export default async function HealthPage() {
  const { supabase } = await requireUser();
  const today = todayISO();
  const dow = (new Date(today + "T00:00:00Z").getUTCDay() + 6) % 7;
  const weekStart = add(today, -dow);
  const days = Array.from({ length: 7 }, (_, i) => add(weekStart, i));
  const monthStart = today.slice(0, 8) + "01";
  const lastMonth = new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 2, 1)).toISOString().slice(0, 10);

  const [habitsQ, logsQ, healthQ, learnQ] = await Promise.all([
    supabase.from("habits").select("*").eq("is_active", true).order("name"),
    supabase.from("habit_logs").select("habit_id, log_date, value").gte("log_date", lastMonth),
    supabase.from("health_logs").select("*").gte("log_date", lastMonth).order("log_date", { ascending: false }),
    supabase.from("learning_items").select("*").order("status").order("title"),
  ]);
  const logs = logsQ.data ?? [];
  const val = (h: string, d: string) => logs.find((l) => l.habit_id === h && l.log_date === d)?.value ?? null;

  const habitSummary = (h: { id: string; kind: string; period: string; target_per_period: number | null }) => {
    const inRange = (from: string, to: string) => logs.filter((l) => l.habit_id === h.id && l.log_date >= from && l.log_date <= to);
    const week = inRange(weekStart, add(weekStart, 6));
    const month = inRange(monthStart, today);
    const target = Number(h.target_per_period ?? 0);
    if (h.kind === "boolean") {
      const weekTarget = h.period === "week" ? target : target * 7;
      const monthTarget = h.period === "week" ? Math.round(target * 4.33) : h.period === "month" ? target : target * Number(today.slice(8));
      return { week: `${week.length}/${weekTarget}`, month: `${month.length}/${monthTarget}`, pct: weekTarget ? (week.length / weekTarget) * 100 : 0 };
    }
    const daysHit = (rows: typeof week) => rows.filter((r) => Number(r.value) >= target).length;
    return { week: `${daysHit(week)}/7 days on target`, month: `${daysHit(month)}/${Number(today.slice(8))} days`, pct: (daysHit(week) / 7) * 100 };
  };

  const health = healthQ.data ?? [];
  const exerciseMonth = health.filter((l) => l.kind === "exercise" && l.log_date >= monthStart).length;
  const exerciseWeek = health.filter((l) => l.kind === "exercise" && l.log_date >= weekStart).length;
  const sleep = health.filter((l) => l.kind === "sleep" && l.log_date >= add(today, -6));
  const avgSleep = sleep.length ? sleep.reduce((s, l) => s + Number(l.value ?? 0), 0) / sleep.length : null;
  const learning = learnQ.data ?? [];
  const books = learning.filter((l) => l.kind === "book" && l.status === "completed").length;
  const courses = learning.filter((l) => l.kind === "course" && l.status === "completed").length;

  return (
    <div className="space-y-6">
      <PageHeader title="Health & Habits" subtitle="Personal development, health and discipline" />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Exercise this week" value={`${exerciseWeek} / 3`} pct={(exerciseWeek / 3) * 100} />
        <Kpi label="Exercise this month" value={`${exerciseMonth} / 12`} pct={(exerciseMonth / 12) * 100} />
        <Kpi label="Books read (2027)" value={`${books} / 6`} pct={(books / 6) * 100} />
        <Kpi label="Courses completed (2027)" value={`${courses} / 2`} pct={(courses / 2) * 100} />
      </div>

      <section className="card overflow-x-auto">
        <div className="mb-3 flex items-center justify-between"><h2 className="card-title">Habit tracker · this week</h2>{avgSleep !== null && <span className="text-xs text-slate-500">Average sleep (7 days): {avgSleep.toFixed(1)} h</span>}</div>
        <table className="w-full text-sm">
          <thead><tr className="text-xs text-slate-500"><th className="py-2 text-left">Habit</th>{days.map((d) => <th key={d} className="px-1 font-medium">{fmtDate(d, "EEE")}<div className="font-normal">{Number(d.slice(8))}</div></th>)}<th className="pl-3 text-left">Week</th><th className="pl-3 text-left">Month</th></tr></thead>
          <tbody>
            {(habitsQ.data ?? []).map((h) => {
              const s = habitSummary(h);
              return (
                <tr key={h.id} className="border-t border-slate-100 dark:border-navy-800">
                  <td className="py-2 pr-2"><div className="font-medium">{h.name}</div><div className="text-xs text-slate-500">{h.target_per_period} {h.unit ?? "times"} per {h.period}</div></td>
                  {days.map((d) => <td key={d} className="px-1 text-center">{d <= today ? <HabitCell habitId={h.id} date={d} kind={h.kind} value={val(h.id, d)} isToday={d === today} /> : null}</td>)}
                  <td className="whitespace-nowrap pl-3 text-xs">{s.week}<div className="mt-1 w-20"><ProgressBar value={s.pct} color="#0d9488" /></div></td>
                  <td className="whitespace-nowrap pl-3 text-xs text-slate-500">{s.month}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <details className="mt-4 text-sm">
          <summary className="cursor-pointer text-navy-600 dark:text-accent-400">Add a habit</summary>
          <form action={addHabit} className="mt-2 grid gap-2 sm:grid-cols-5">
            <input name="name" required placeholder="Habit" className="input sm:col-span-2" />
            <select name="kind" className="input" aria-label="Type"><option value="boolean">Yes / no</option><option value="quantity">Quantity</option><option value="duration">Duration</option><option value="count">Count</option></select>
            <input name="target_per_period" type="number" step="any" placeholder="Target" className="input" />
            <select name="period" className="input" aria-label="Per"><option value="day">per day</option><option value="week">per week</option><option value="month">per month</option></select>
            <input name="unit" placeholder="Unit (e.g. minutes)" className="input" />
            <button className="btn-primary">Add</button>
          </form>
        </details>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card">
          <h2 className="card-title mb-3">Health &amp; wellness log</h2>
          <form action={addHealthLog} className="mb-4 grid gap-2 text-sm sm:grid-cols-3">
            <select name="kind" className="input" aria-label="Type">
              <option value="exercise">Exercise session</option><option value="sleep">Sleep (hours)</option><option value="water">Water (litres)</option>
              <option value="checkup">Health check-up</option><option value="meal">Eating habit</option><option value="weight">Weight (kg)</option><option value="wellness">Wellness activity</option>
            </select>
            <input name="log_date" type="date" defaultValue={today} className="input" aria-label="Date" />
            <input name="value" type="number" step="any" placeholder="Value" className="input" />
            <input name="duration_minutes" type="number" placeholder="Minutes" className="input" />
            <input name="notes" placeholder="Notes" className="input" />
            <button className="btn-primary">Log</button>
          </form>
          {health.length ? (
            <ul className="divide-y divide-slate-100 text-sm dark:divide-navy-800">
              {health.slice(0, 15).map((l) => <li key={l.id} className="flex justify-between py-1.5"><span className="capitalize">{l.kind}{l.value !== null && ` · ${l.value}`}{l.duration_minutes && ` · ${l.duration_minutes} min`}{l.notes && <span className="text-slate-500"> · {l.notes}</span>}</span><span className="text-xs text-slate-500">{fmtDate(l.log_date, "d MMM")}</span></li>)}
            </ul>
          ) : <Empty>No entries yet.</Empty>}
        </section>

        <section className="card">
          <h2 className="card-title mb-3">Reading &amp; learning</h2>
          <form action={addLearning} className="mb-4 grid gap-2 text-sm sm:grid-cols-4">
            <select name="kind" className="input" aria-label="Type"><option value="book">Book</option><option value="course">Course</option><option value="workshop">Workshop</option><option value="article">Article</option></select>
            <input name="title" required placeholder="Title" className="input sm:col-span-2" />
            <input name="author_provider" placeholder="Author / provider" className="input" />
            <input name="topic" placeholder="Topic (AI, leadership…)" className="input sm:col-span-3" />
            <button className="btn-primary">Add</button>
          </form>
          {learning.length ? (
            <ul className="space-y-3 text-sm">
              {learning.map((l) => (
                <li key={l.id} className="rounded-xl border border-slate-200 p-3 dark:border-navy-800">
                  <div className="flex justify-between gap-2"><span><span className="badge mr-1 bg-teal-50 capitalize text-teal-800 dark:bg-teal-950 dark:text-teal-200">{l.kind}</span><b>{l.title}</b>{l.author_provider && <span className="text-slate-500"> · {l.author_provider}</span>}</span>
                    {l.completed_on && <span className="text-xs text-emerald-600">done {fmtDate(l.completed_on, "d MMM")}</span>}</div>
                  <form action={updateLearning} className="mt-2 grid gap-2 sm:grid-cols-[auto_1fr_auto]">
                    <input type="hidden" name="id" value={l.id} />
                    <select name="status" defaultValue={l.status} className="input !py-1" aria-label="Status"><option value="planned">Planned</option><option value="in_progress">In progress</option><option value="completed">Completed</option><option value="dropped">Dropped</option></select>
                    <input name="notes" defaultValue={l.notes ?? ""} placeholder="Learning notes" className="input !py-1" />
                    <button className="btn-ghost !px-2 !py-1 text-xs">Save</button>
                    <input name="practical_application" defaultValue={l.practical_application ?? ""} placeholder="How I will apply it" className="input !py-1 sm:col-span-3" />
                  </form>
                </li>
              ))}
            </ul>
          ) : <Empty>Add the books and courses you plan for 2027.</Empty>}
        </section>
      </div>
    </div>
  );
}

function Kpi({ label, value, pct }: { label: string; value: string; pct: number }) {
  return (
    <div className="card !p-4">
      <div className="text-xs text-slate-500">{label}</div>
      <div className="my-1 text-xl font-bold tabular-nums">{value}</div>
      <ProgressBar value={pct} color="#0d9488" />
    </div>
  );
}
