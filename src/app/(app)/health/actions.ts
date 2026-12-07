"use server";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/supabase/server";

const nn = (v: FormDataEntryValue | null) => (v === null || v === "" ? null : String(v));
const num = (v: FormDataEntryValue | null) => (v === null || v === "" ? null : Number(v));

/** Keeps the measurable G8 (exercise sessions) and G9 (books + courses) goals in step with the logs. */
async function syncGoals() {
  const { supabase } = await requireUser();
  const { count: sessions } = await supabase.from("health_logs").select("id", { count: "exact", head: true })
    .eq("kind", "exercise").gte("log_date", "2027-01-01").lte("log_date", "2027-12-31");
  const { count: learned } = await supabase.from("learning_items").select("id", { count: "exact", head: true })
    .eq("status", "completed").in("kind", ["book", "course"]).gte("completed_on", "2027-01-01");
  await supabase.from("goals").update({ current_value: sessions ?? 0 }).eq("code", "G8");
  await supabase.from("goals").update({ current_value: learned ?? 0 }).eq("code", "G9");
}

function refresh() { revalidatePath("/health"); revalidatePath("/"); revalidatePath("/goals"); }

export async function logHabit(habitId: string, date: string, value: number | null) {
  const { supabase } = await requireUser();
  if (value === null || value === 0) await supabase.from("habit_logs").delete().eq("habit_id", habitId).eq("log_date", date);
  else {
    const { error } = await supabase.from("habit_logs").upsert({ habit_id: habitId, log_date: date, value }, { onConflict: "habit_id,log_date" });
    if (error) throw new Error(error.message);
  }
  // An exercise habit tick also counts as an exercise session.
  const { data: h } = await supabase.from("habits").select("name").eq("id", habitId).single();
  if (h?.name?.toLowerCase().startsWith("exercise")) {
    await supabase.from("health_logs").delete().eq("kind", "exercise").eq("log_date", date).eq("notes", "From habit tracker");
    if (value) await supabase.from("health_logs").insert({ kind: "exercise", log_date: date, notes: "From habit tracker" });
  }
  await syncGoals();
  refresh();
}

export async function addHealthLog(fd: FormData) {
  const { supabase } = await requireUser();
  const { error } = await supabase.from("health_logs").insert({
    kind: String(fd.get("kind")), log_date: String(fd.get("log_date")), value: num(fd.get("value")), unit: nn(fd.get("unit")),
    duration_minutes: num(fd.get("duration_minutes")), notes: nn(fd.get("notes")),
  });
  if (error) throw new Error(error.message);
  await syncGoals();
  refresh();
}

export async function addHabit(fd: FormData) {
  const { supabase } = await requireUser();
  const name = String(fd.get("name") ?? "").trim();
  if (!name) return;
  const { error } = await supabase.from("habits").insert({
    name, kind: String(fd.get("kind") || "boolean"), unit: nn(fd.get("unit")),
    target_per_period: num(fd.get("target_per_period")), period: String(fd.get("period") || "day"),
  });
  if (error) throw new Error(error.message);
  refresh();
}

export async function addLearning(fd: FormData) {
  const { supabase } = await requireUser();
  const title = String(fd.get("title") ?? "").trim();
  if (!title) return;
  const { data: g } = await supabase.from("goals").select("id").eq("code", "G9").maybeSingle();
  const { error } = await supabase.from("learning_items").insert({
    title, kind: String(fd.get("kind") || "book"), author_provider: nn(fd.get("author_provider")), topic: nn(fd.get("topic")),
    status: "planned", goal_id: g?.id ?? null,
  });
  if (error) throw new Error(error.message);
  refresh();
}

export async function updateLearning(fd: FormData) {
  const { supabase } = await requireUser();
  const status = String(fd.get("status"));
  const today = new Date().toISOString().slice(0, 10);
  const patch: Record<string, unknown> = { status, notes: nn(fd.get("notes")), practical_application: nn(fd.get("practical_application")) };
  if (status === "in_progress") patch.started_on = today;
  if (status === "completed") patch.completed_on = today;
  const { error } = await supabase.from("learning_items").update(patch).eq("id", String(fd.get("id")));
  if (error) throw new Error(error.message);
  await syncGoals();
  refresh();
}
