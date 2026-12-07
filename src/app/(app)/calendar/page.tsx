import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import clsx from "clsx";
import { requireUser } from "@/lib/supabase/server";
import { fmtDate, todayISO } from "@/lib/format";
import { expand, CATEGORY_COLOR, type CalEvent, type Occurrence } from "@/lib/recurrence";
import { PageHeader } from "@/components/ui";
import { EventForm } from "./EventForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Calendar" };

type View = "day" | "week" | "month" | "year";
const iso = (d: Date) => d.toISOString().slice(0, 10);
const d0 = (s: string) => new Date(s + "T00:00:00Z");
const add = (s: string, n: number) => iso(new Date(d0(s).getTime() + n * 86400000));

function range(view: View, date: string): [string, string] {
  const d = d0(date);
  if (view === "day") return [date, date];
  if (view === "week") { const dow = (d.getUTCDay() + 6) % 7; const s = add(date, -dow); return [s, add(s, 6)]; }
  if (view === "month") {
    const first = iso(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)));
    const last = iso(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)));
    return [add(first, -((d0(first).getUTCDay() + 6) % 7)), add(last, 6 - ((d0(last).getUTCDay() + 6) % 7))];
  }
  return [`${d.getUTCFullYear()}-01-01`, `${d.getUTCFullYear()}-12-31`];
}

function shift(view: View, date: string, dir: 1 | -1) {
  const d = d0(date);
  if (view === "day") return add(date, dir);
  if (view === "week") return add(date, 7 * dir);
  if (view === "month") return iso(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + dir, 1)));
  return `${d.getUTCFullYear() + dir}-01-01`;
}

export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ view?: string; date?: string }> }) {
  const sp = await searchParams;
  const view = (["day", "week", "month", "year"].includes(sp.view ?? "") ? sp.view : "month") as View;
  const today = todayISO();
  const date = /^\d{4}-\d{2}-\d{2}$/.test(sp.date ?? "") ? sp.date! : today < "2027-01-01" && view === "year" ? "2027-01-01" : today;
  const [from, to] = range(view, date);

  const { supabase } = await requireUser();
  const { data } = await supabase.from("calendar_events").select("id, title, starts_at, ends_at, all_day, category, recurrence, milestone_id, description")
    .or(`and(starts_at.gte.${from}T00:00:00Z,starts_at.lte.${to}T23:59:59Z),recurrence.not.is.null`);
  const occ = expand((data ?? []) as CalEvent[], from, to);
  const byDay = (day: string) => occ.filter((o) => o.date === day);

  const title = view === "day" ? fmtDate(date, "EEEE d MMMM yyyy")
    : view === "week" ? `${fmtDate(from, "d MMM")} – ${fmtDate(to, "d MMM yyyy")}`
    : view === "month" ? fmtDate(date, "MMMM yyyy") : fmtDate(date, "yyyy");
  const href = (v: View, d: string) => `/calendar?view=${v}&date=${d}`;

  return (
    <div className="space-y-4">
      <PageHeader title="Calendar" subtitle="Ghana time · milestones are editable events" />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1">
          <Link href={href(view, shift(view, date, -1))} className="btn-ghost !p-2" aria-label="Previous"><ChevronLeft className="h-5 w-5" /></Link>
          <Link href={href(view, today)} className="btn-ghost !px-3 !py-1.5 border border-slate-200 dark:border-navy-700">Today</Link>
          <Link href={href(view, shift(view, date, 1))} className="btn-ghost !p-2" aria-label="Next"><ChevronRight className="h-5 w-5" /></Link>
          <h2 className="ml-2 text-lg font-semibold">{title}</h2>
        </div>
        <div className="flex rounded-xl border border-slate-200 p-0.5 dark:border-navy-700">
          {(["day", "week", "month", "year"] as View[]).map((v) => (
            <Link key={v} href={href(v, date)} className={clsx("rounded-lg px-3 py-1.5 text-sm capitalize", v === view ? "bg-navy-700 text-white" : "text-slate-600 dark:text-slate-300")}>{v}</Link>
          ))}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-4">
        <div className="lg:col-span-3">
          {view === "month" && (
            <div className="card !p-2">
              <div className="grid grid-cols-7 text-center text-xs font-semibold text-slate-500">
                {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <div key={d} className="py-2">{d}</div>)}
              </div>
              <div className="grid grid-cols-7 gap-px overflow-hidden rounded-xl bg-slate-200 dark:bg-navy-800">
                {Array.from({ length: (d0(to).getTime() - d0(from).getTime()) / 86400000 + 1 }, (_, i) => add(from, i)).map((day) => (
                  <Link key={day} href={href("day", day)} className={clsx("min-h-20 bg-white p-1 text-xs sm:min-h-24 dark:bg-navy-900", day.slice(5, 7) !== date.slice(5, 7) && "opacity-40")}>
                    <div className={clsx("mb-1 flex h-6 w-6 items-center justify-center rounded-full", day === today && "bg-accent-500 font-bold text-navy-950")}>{Number(day.slice(8))}</div>
                    {byDay(day).slice(0, 3).map((o) => <Chip key={o.id + o.date} o={o} />)}
                    {byDay(day).length > 3 && <div className="text-slate-500">+{byDay(day).length - 3} more</div>}
                  </Link>
                ))}
              </div>
            </div>
          )}
          {(view === "week" || view === "day") && (
            <div className="card divide-y divide-slate-100 dark:divide-navy-800">
              {Array.from({ length: view === "week" ? 7 : 1 }, (_, i) => add(from, i)).map((day) => (
                <div key={day} className="py-3">
                  <div className={clsx("mb-2 text-sm font-semibold", day === today && "text-accent-600")}>{fmtDate(day, "EEEE d MMM")}</div>
                  {byDay(day).length ? byDay(day).map((o) => (
                    <div key={o.id + o.date} className="mb-1 flex items-start gap-3 text-sm">
                      <span className="w-14 shrink-0 text-slate-500">{o.all_day ? "All day" : fmtDate(o.starts_at, "HH:mm")}</span>
                      <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full" style={{ background: CATEGORY_COLOR[o.category] ?? "#64748b" }} />
                      <span>{o.title}{o.milestone_id && <span className="ml-1 text-xs text-slate-400">milestone</span>}</span>
                    </div>
                  )) : <div className="text-sm text-slate-400">Nothing scheduled.</div>}
                </div>
              ))}
            </div>
          )}
          {view === "year" && (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 12 }, (_, m) => {
                const y = date.slice(0, 4);
                const mm = String(m + 1).padStart(2, "0");
                const items = occ.filter((o) => o.date.slice(5, 7) === mm);
                return (
                  <Link key={m} href={href("month", `${y}-${mm}-01`)} className="card block hover:shadow-md">
                    <div className="mb-2 font-semibold">{fmtDate(`${y}-${mm}-01`, "MMMM")}</div>
                    {items.length ? items.slice(0, 5).map((o) => (
                      <div key={o.id + o.date} className="truncate text-xs"><span className="text-slate-500">{Number(o.date.slice(8))}</span> · {o.title}</div>
                    )) : <div className="text-xs text-slate-400">No events</div>}
                    {items.length > 5 && <div className="text-xs text-slate-500">+{items.length - 5} more</div>}
                  </Link>
                );
              })}
            </div>
          )}
        </div>
        <aside className="space-y-4">
          <section className="card">
            <h2 className="card-title mb-3">Add event</h2>
            <EventForm defaultDate={view === "day" ? date : today} />
          </section>
          <section className="card text-xs">
            <h2 className="card-title mb-2">Categories</h2>
            {Object.entries(CATEGORY_COLOR).map(([k, c]) => <div key={k} className="flex items-center gap-2 capitalize"><span className="h-2.5 w-2.5 rounded-full" style={{ background: c }} />{k}</div>)}
            <p className="mt-3 text-slate-500">Google Calendar sync: not connected yet.</p>
          </section>
        </aside>
      </div>
    </div>
  );
}

function Chip({ o }: { o: Occurrence }) {
  return (
    <div className="mb-0.5 truncate rounded px-1 py-0.5 text-[10px] text-white sm:text-[11px]" style={{ background: CATEGORY_COLOR[o.category] ?? "#64748b" }} title={o.title}>
      {o.title}
    </div>
  );
}
