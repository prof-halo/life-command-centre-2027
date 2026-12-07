"use server";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/supabase/server";
import { todayISO } from "@/lib/format";
import { executionScore } from "@/lib/score";

function refresh() {
  revalidatePath("/planner");
  revalidatePath("/");
}

const nullable = (v: FormDataEntryValue | null) => (v === null || v === "" ? null : String(v));

export async function createTask(formData: FormData) {
  const { supabase } = await requireUser();
  const title = String(formData.get("title") ?? "").trim();
  if (!title) return;
  const { error } = await supabase.from("tasks").insert({
    title,
    due_date: nullable(formData.get("due_date")) ?? todayISO(),
    due_time: nullable(formData.get("due_time")),
    priority: String(formData.get("priority") || "medium"),
    category: nullable(formData.get("category")),
    goal_id: nullable(formData.get("goal_id")),
    project_id: nullable(formData.get("project_id")),
    parent_task_id: nullable(formData.get("parent_task_id")),
    estimated_minutes: formData.get("estimated_minutes") ? Number(formData.get("estimated_minutes")) : null,
    recurrence: nullable(formData.get("recurrence")),
    notes: nullable(formData.get("notes")),
  });
  if (error) throw new Error(error.message);
  refresh();
}

/** Creates the next occurrence of a recurring task when one is completed. */
function nextDate(iso: string, rule: string) {
  const d = new Date(iso + "T00:00:00Z");
  if (rule.includes("FREQ=DAILY")) d.setUTCDate(d.getUTCDate() + 1);
  else if (rule.includes("FREQ=WEEKLY")) d.setUTCDate(d.getUTCDate() + 7);
  else if (rule.includes("FREQ=MONTHLY")) d.setUTCMonth(d.getUTCMonth() + 1);
  else return null;
  return d.toISOString().slice(0, 10);
}

export async function completeTask(id: string, done: boolean, actualMinutes?: number | null) {
  const { supabase } = await requireUser();
  const { data: t } = await supabase.from("tasks").select("*").eq("id", id).single();
  const { error } = await supabase.from("tasks").update({
    status: done ? "done" : "todo",
    completed_at: done ? new Date().toISOString() : null,
    ...(actualMinutes ? { actual_minutes: actualMinutes } : {}),
  }).eq("id", id);
  if (error) throw new Error(error.message);
  if (done && t?.recurrence && t.due_date) {
    const next = nextDate(t.due_date, t.recurrence);
    if (next) {
      const { id: _id, created_at: _c, completed_at: _ca, status: _s, actual_minutes: _am, rescheduled_count: _r, ...rest } = t;
      void _id; void _c; void _ca; void _s; void _am; void _r;
      const { data: exists } = await supabase.from("tasks").select("id").eq("title", t.title).eq("due_date", next).maybeSingle();
      if (!exists) await supabase.from("tasks").insert({ ...rest, due_date: next, status: "todo" });
    }
  }
  await updateScore();
  refresh();
}

export async function rescheduleTask(id: string, toDate: string) {
  const { supabase } = await requireUser();
  const { data: t } = await supabase.from("tasks").select("rescheduled_count").eq("id", id).single();
  const { error } = await supabase.from("tasks").update({ due_date: toDate, rescheduled_count: (t?.rescheduled_count ?? 0) + 1 }).eq("id", id);
  if (error) throw new Error(error.message);
  refresh();
}

export async function deleteTask(id: string) {
  const { supabase } = await requireUser();
  await supabase.from("tasks").update({ status: "cancelled" }).eq("id", id);
  refresh();
}

export async function setPriorities(ids: string[]) {
  const { supabase, user } = await requireUser();
  const plan_date = todayISO();
  const { error } = await supabase.from("daily_plans").upsert(
    { owner_id: user!.id, plan_date, priority_task_ids: ids.slice(0, 3), morning_done_at: new Date().toISOString() },
    { onConflict: "owner_id,plan_date" },
  );
  if (error) throw new Error(error.message);
  await updateScore();
  refresh();
}

export async function saveEveningReview(formData: FormData) {
  const { supabase, user } = await requireUser();
  const plan_date = todayISO();
  const fields = ["accomplished", "unfinished", "why_unfinished", "move_to_tomorrow", "lesson"] as const;
  const row: Record<string, unknown> = { owner_id: user!.id, plan_date, evening_done_at: new Date().toISOString() };
  fields.forEach((f) => (row[f] = nullable(formData.get(f))));
  const { error } = await supabase.from("daily_plans").upsert(row, { onConflict: "owner_id,plan_date" });
  if (error) throw new Error(error.message);
  // Move every unfinished task due today to tomorrow if requested.
  if (formData.get("carry_over") === "on") {
    const tomorrow = new Date(Date.parse(plan_date + "T00:00:00Z") + 86400000).toISOString().slice(0, 10);
    const { data: open } = await supabase.from("tasks").select("id, rescheduled_count").lte("due_date", plan_date).in("status", ["todo", "in_progress"]);
    for (const t of open ?? []) {
      await supabase.from("tasks").update({ due_date: tomorrow, rescheduled_count: (t.rescheduled_count ?? 0) + 1 }).eq("id", t.id);
    }
  }
  await updateScore();
  refresh();
}

async function updateScore() {
  const { supabase, user } = await requireUser();
  const plan_date = todayISO();
  const [{ data: plan }, { data: tasks }] = await Promise.all([
    supabase.from("daily_plans").select("priority_task_ids").eq("plan_date", plan_date).maybeSingle(),
    supabase.from("tasks").select("id, status, priority, due_date, completed_at").is("parent_task_id", null)
      .or(`due_date.eq.${plan_date},and(status.eq.done,completed_at.gte.${plan_date}T00:00:00Z)`),
  ]);
  const ids: string[] = plan?.priority_task_ids ?? [];
  const relevant = (tasks ?? []).filter((t) => t.due_date === plan_date || ids.includes(t.id) || t.status === "done");
  const score = executionScore(relevant, ids);
  await supabase.from("daily_plans").upsert({ owner_id: user!.id, plan_date, execution_score: score }, { onConflict: "owner_id,plan_date" });
}
