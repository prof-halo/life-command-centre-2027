import { requireUser } from "@/lib/supabase/server";
import { LIFE_AREAS, STATUS_LABEL, type LifeArea, fmtDate, fmtGHS, todayISO } from "@/lib/format";
import { Empty, PageHeader, ProgressBar, StatusBadge } from "@/components/ui";
import { addProjectMilestone, createProject, updateProject } from "./actions";
import { MsCheck } from "./MsCheck";

export const dynamic = "force-dynamic";
export const metadata = { title: "Projects" };

export default async function ProjectsPage() {
  const { supabase } = await requireUser();
  const today = todayISO();
  const [pQ, mQ, tQ, gQ, bQ, aQ] = await Promise.all([
    supabase.from("projects").select("*").order("end_date"),
    supabase.from("milestones").select("id, project_id, title, due_date, status").not("project_id", "is", null).order("due_date"),
    supabase.from("tasks").select("id, project_id, title, status, due_date").not("project_id", "is", null).neq("status", "cancelled"),
    supabase.from("goals").select("id, code, title").eq("level", "annual").order("sort_order"),
    supabase.from("businesses").select("id, name").order("name"),
    supabase.from("attachments").select("entity_id").eq("entity", "project"),
  ]);
  const projects = pQ.data ?? [];

  return (
    <div className="space-y-6">
      <PageHeader title="Projects" subtitle="Significant personal, academic and business projects, linked to your annual goals" />
      <details className="card">
        <summary className="cursor-pointer font-semibold">New project</summary>
        <form action={createProject} className="mt-3 grid gap-2 text-sm sm:grid-cols-3">
          <input name="name" required placeholder="Project name" className="input sm:col-span-2" />
          <select name="category" className="input" aria-label="Category">{Object.entries(LIFE_AREAS).map(([k, v]) => <option key={k} value={k}>{v.short}</option>)}</select>
          <textarea name="description" rows={2} placeholder="Description" className="input sm:col-span-3" />
          <select name="goal_id" className="input" aria-label="Linked goal" defaultValue=""><option value="">Link to goal…</option>{gQ.data?.map((g) => <option key={g.id} value={g.id}>{g.code} {g.title}</option>)}</select>
          <select name="business_id" className="input" aria-label="Business" defaultValue=""><option value="">Business (optional)…</option>{bQ.data?.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select>
          <input name="budget" type="number" step="0.01" placeholder="Budget (GHS)" className="input" />
          <input name="start_date" type="date" className="input" aria-label="Start date" />
          <input name="end_date" type="date" className="input" aria-label="End date" />
          <button className="btn-primary">Create project</button>
        </form>
      </details>

      {projects.length ? (
        <div className="grid gap-4 lg:grid-cols-2">
          {projects.map((p) => {
            const ms = (mQ.data ?? []).filter((m) => m.project_id === p.id);
            const tasks = (tQ.data ?? []).filter((t) => t.project_id === p.id);
            const units = ms.length + tasks.length;
            const done = ms.filter((m) => m.status === "done").length + tasks.filter((t) => t.status === "done").length;
            const progress = units ? (done / units) * 100 : 0;
            const late = p.end_date && p.end_date < today && p.status !== "completed";
            const goal = gQ.data?.find((g) => g.id === p.goal_id);
            const docs = (aQ.data ?? []).filter((a) => a.entity_id === p.id).length;
            return (
              <section key={p.id} className="card">
                <div className="mb-1 flex items-start justify-between gap-2">
                  <h2 className="font-semibold">{p.name}{p.is_private && <span className="ml-1 text-xs text-pink-600">private</span>}</h2>
                  <StatusBadge status={late ? "overdue" : p.status} />
                </div>
                <div className="mb-3 text-xs text-slate-500">
                  {LIFE_AREAS[p.category as LifeArea].short}{goal && ` · ${goal.code}`} · {fmtDate(p.start_date, "d MMM")} – {fmtDate(p.end_date, "d MMM yyyy")}{p.budget && ` · budget ${fmtGHS(Number(p.budget))}`}{docs ? ` · ${docs} document${docs > 1 ? "s" : ""}` : ""}
                </div>
                {p.description && <p className="mb-3 text-sm text-slate-600 dark:text-slate-300">{p.description}</p>}
                <ProgressBar value={progress} color={LIFE_AREAS[p.category as LifeArea].color} />
                <div className="mt-1 text-xs text-slate-500">{units ? `${done}/${units} milestones and tasks done` : "Add milestones or link tasks to measure progress"}</div>
                <ul className="mt-3 space-y-1 text-sm">
                  {ms.map((m) => <li key={m.id} className="flex items-center gap-2"><MsCheck id={m.id} done={m.status === "done"} label={m.title} /><span className={`flex-1 ${m.status === "done" ? "text-slate-400 line-through" : ""}`}>{m.title}</span><span className="text-xs text-slate-500">{fmtDate(m.due_date, "d MMM")}</span></li>)}
                </ul>
                <form action={addProjectMilestone} className="mt-2 flex gap-2 text-sm">
                  <input type="hidden" name="project_id" value={p.id} />
                  <input name="title" required placeholder="Add milestone" className="input !py-1.5" />
                  <input name="due_date" type="date" className="input !w-auto !py-1.5" aria-label="Due date" />
                  <button className="btn-ghost !px-2 !py-1 text-xs">Add</button>
                </form>
                <details className="mt-3 text-sm">
                  <summary className="cursor-pointer text-navy-600 dark:text-accent-400">Status, risks &amp; notes</summary>
                  <form action={updateProject} className="mt-2 space-y-2">
                    <input type="hidden" name="id" value={p.id} />
                    <div className="grid gap-2 sm:grid-cols-3">
                      <select name="status" defaultValue={p.status} className="input" aria-label="Status">{Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                      <input name="budget" type="number" step="0.01" defaultValue={p.budget ?? ""} placeholder="Budget" className="input" />
                      <input name="end_date" type="date" defaultValue={p.end_date ?? ""} className="input" aria-label="End date" />
                    </div>
                    <textarea name="risks" rows={2} defaultValue={p.risks ?? ""} placeholder="Risks" className="input" />
                    <textarea name="notes" rows={2} defaultValue={p.notes ?? ""} placeholder="Notes" className="input" />
                    <button className="btn-primary">Save</button>
                  </form>
                </details>
              </section>
            );
          })}
        </div>
      ) : <Empty>No projects yet.</Empty>}
    </div>
  );
}
