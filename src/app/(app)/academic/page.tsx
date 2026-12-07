import Link from "next/link";
import { requireUser } from "@/lib/supabase/server";
import { daysUntil, fmtDate, todayISO } from "@/lib/format";
import { Empty, PageHeader, ProgressBar } from "@/components/ui";
import { StageSelect } from "./StageSelect";
import { STAGES } from "./stages";
import { addCareerRecord, addResearch } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Academic & Career" };

const KINDS = ["publication", "workshop", "presentation", "conference", "leadership", "grant", "collaboration", "consultancy", "award", "teaching", "communication", "other"];

export default async function AcademicPage() {
  const { supabase } = await requireUser();
  const today = todayISO();
  const [{ data: goals }, { data: research }, { data: records }] = await Promise.all([
    supabase.from("goal_progress").select("id, code, title, progress").in("code", ["G1", "G2", "G3", "G4"]).order("sort_order"),
    supabase.from("research_outputs").select("*").order("target_submission_date"),
    supabase.from("career_records").select("*").order("record_date", { ascending: false }),
  ]);
  const ids = (goals ?? []).map((g) => g.id);
  const { data: ms } = await supabase.from("milestones").select("id, goal_id, title, due_date, status").in("goal_id", ids.length ? ids : ["00000000-0000-0000-0000-000000000000"]).order("due_date");
  const stageIndex = (s: string) => STAGES.findIndex(([k]) => k === s);
  const submitted = (research ?? []).filter((r) => stageIndex(r.stage) >= stageIndex("submitted") && r.stage !== "rejected" && r.kind === "journal_article" && !/CDC/.test(r.title)).length;

  return (
    <div className="space-y-6">
      <PageHeader title="Academic & Career" subtitle="PhD completion, research profile, Programmes Coordinator role and promotion portfolio" />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {(goals ?? []).map((g) => (
          <Link key={g.id} href={`/goals/${g.id}`} className="card block hover:shadow-md">
            <div className="mb-2 text-sm font-semibold"><span className="text-slate-400">{g.code}</span> {g.title}</div>
            <ProgressBar value={Number(g.progress)} color="#2563eb" />
            <div className="mt-1 text-xs text-slate-500">{Number(g.progress).toFixed(0)}%</div>
            <ul className="mt-3 space-y-1 text-xs">
              {(ms ?? []).filter((m) => m.goal_id === g.id && m.status !== "done").slice(0, 3).map((m) => {
                const d = m.due_date ? daysUntil(m.due_date, today) : null;
                return <li key={m.id} className="flex justify-between gap-2"><span className="truncate">{m.title}</span><span className={d !== null && d < 0 ? "text-red-600" : "text-slate-500"}>{fmtDate(m.due_date, "d MMM")}</span></li>;
              })}
            </ul>
          </Link>
        ))}
      </div>

      <section className="card">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="card-title">Research pipeline</h2>
          <span className="text-sm text-slate-500">Journal manuscripts submitted in 2027: <b className="text-navy-800 dark:text-white">{submitted} of 2</b></span>
        </div>
        <div className="mb-4 flex gap-1 overflow-x-auto pb-2 text-[10px]">
          {STAGES.filter(([k]) => k !== "rejected").map(([k, l]) => {
            const n = (research ?? []).filter((r) => r.stage === k).length;
            return <div key={k} className={`min-w-20 rounded-lg px-2 py-1.5 text-center ${n ? "bg-navy-700 text-white" : "bg-slate-100 text-slate-500 dark:bg-navy-800"}`}><div className="font-bold">{n}</div>{l}</div>;
          })}
        </div>
        {research?.length ? (
          <ul className="divide-y divide-slate-100 dark:divide-navy-800">
            {research.map((r) => {
              const d = r.target_submission_date ? daysUntil(r.target_submission_date, today) : null;
              return (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <div>
                    <div className="text-sm font-medium">{r.title}</div>
                    <div className="text-xs text-slate-500">
                      {r.target_journal ? `${r.target_journal} · ` : ""}Target {fmtDate(r.target_submission_date)}
                      {d !== null && stageIndex(r.stage) < stageIndex("submitted") && <span className={d < 0 ? " text-red-600" : d <= 30 ? " text-amber-600" : ""}> ({d < 0 ? `${-d} days late` : `${d} days left`})</span>}
                    </div>
                  </div>
                  <StageSelect id={r.id} stage={r.stage} />
                </li>
              );
            })}
          </ul>
        ) : <Empty>No manuscripts yet.</Empty>}
        <form action={addResearch} className="mt-4 grid gap-2 sm:grid-cols-5">
          <input name="title" required placeholder="Manuscript title" className="input sm:col-span-2" />
          <input name="target_journal" placeholder="Target journal" className="input" />
          <input name="target_submission_date" type="date" className="input" aria-label="Target submission date" />
          <button className="btn-primary">Add</button>
        </form>
      </section>

      <section className="card">
        <h2 className="card-title mb-3">Promotion portfolio records</h2>
        <form action={addCareerRecord} className="mb-4 grid gap-2 sm:grid-cols-5">
          <select name="kind" className="input" aria-label="Type">{KINDS.map((k) => <option key={k} value={k} className="capitalize">{k}</option>)}</select>
          <input name="title" required placeholder="Title" className="input sm:col-span-2" />
          <input name="record_date" type="date" className="input" aria-label="Date" />
          <button className="btn-primary">Record</button>
          <input name="organisation" placeholder="Organisation / venue" className="input sm:col-span-2" />
          <input name="description" placeholder="Details" className="input sm:col-span-3" />
        </form>
        {records?.length ? (
          <ul className="divide-y divide-slate-100 text-sm dark:divide-navy-800">
            {records.map((r) => (
              <li key={r.id} className="flex justify-between gap-3 py-2">
                <span><span className="badge mr-2 bg-navy-50 capitalize text-navy-700 dark:bg-navy-800 dark:text-navy-100">{r.kind}</span>{r.title}{r.organisation && <span className="text-slate-500"> · {r.organisation}</span>}</span>
                <span className="whitespace-nowrap text-xs text-slate-500">{fmtDate(r.record_date)}</span>
              </li>
            ))}
          </ul>
        ) : <Empty>Record publications, workshops, presentations, leadership contributions, grants and collaborations here as they happen.</Empty>}
      </section>
    </div>
  );
}
