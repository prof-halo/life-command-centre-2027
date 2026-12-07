"use server";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/supabase/server";

export async function toggleMilestone(id: string, goalId: string, done: boolean) {
  const { supabase } = await requireUser();
  const { error } = await supabase.from("milestones")
    .update({ status: done ? "done" : "todo", completed_at: done ? new Date().toISOString() : null })
    .eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath(`/goals/${goalId}`);
  revalidatePath("/goals");
  revalidatePath("/");
}

export async function setManualProgress(formData: FormData) {
  const goalId = String(formData.get("goal_id"));
  const progress = Number(formData.get("progress"));
  const reason = String(formData.get("reason") ?? "").trim();
  if (!(progress >= 0 && progress <= 100)) throw new Error("Progress must be between 0 and 100.");
  if (reason.length < 3) throw new Error("Please explain the adjustment.");
  const { supabase } = await requireUser();
  const { error } = await supabase.rpc("set_goal_progress", { p_goal: goalId, p_progress: progress, p_reason: reason });
  if (error) throw new Error(error.message);
  revalidatePath(`/goals/${goalId}`);
  revalidatePath("/");
}

export async function updateMeasure(formData: FormData) {
  const goalId = String(formData.get("goal_id"));
  const value = Number(formData.get("current_value"));
  const reason = String(formData.get("reason") ?? "").trim() || "Measured value updated";
  const { supabase } = await requireUser();
  const { data: g } = await supabase.from("goals").select("current_value, owner_id").eq("id", goalId).single();
  const { error } = await supabase.from("goals").update({ current_value: value }).eq("id", goalId);
  if (error) throw new Error(error.message);
  await supabase.from("goal_progress_log").insert({ goal_id: goalId, owner_id: g?.owner_id, old_value: g?.current_value, new_value: value, reason });
  revalidatePath(`/goals/${goalId}`);
  revalidatePath("/");
}

export async function setStatus(formData: FormData) {
  const goalId = String(formData.get("goal_id"));
  const status = String(formData.get("status"));
  const { supabase } = await requireUser();
  const { data: g } = await supabase.from("goals").select("owner_id, status").eq("id", goalId).single();
  const { error } = await supabase.from("goals").update({ status }).eq("id", goalId);
  if (error) throw new Error(error.message);
  await supabase.from("goal_progress_log").insert({ goal_id: goalId, owner_id: g?.owner_id, reason: `Status changed from ${g?.status} to ${status}` });
  revalidatePath(`/goals/${goalId}`);
  revalidatePath("/");
}

export async function addMilestone(formData: FormData) {
  const goalId = String(formData.get("goal_id"));
  const title = String(formData.get("title") ?? "").trim();
  const due = String(formData.get("due_date") ?? "") || null;
  if (!title) return;
  const { supabase } = await requireUser();
  const { data: g } = await supabase.from("goals").select("owner_id").eq("id", goalId).single();
  const { error } = await supabase.from("milestones").insert({ goal_id: goalId, owner_id: g?.owner_id, title, due_date: due, sort_order: 99 });
  if (error) throw new Error(error.message);
  revalidatePath(`/goals/${goalId}`);
}
