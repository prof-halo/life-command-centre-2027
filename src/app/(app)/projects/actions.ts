"use server";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/supabase/server";

const nn = (v: FormDataEntryValue | null) => (v === null || v === "" ? null : String(v));
const num = (v: FormDataEntryValue | null) => (v === null || v === "" ? null : Number(v));
const refresh = () => { revalidatePath("/projects"); revalidatePath("/"); };

export async function createProject(fd: FormData) {
  const { supabase } = await requireUser();
  const name = String(fd.get("name") ?? "").trim();
  if (!name) return;
  const category = String(fd.get("category"));
  const { error } = await supabase.from("projects").insert({
    name, category, description: nn(fd.get("description")), goal_id: nn(fd.get("goal_id")), business_id: nn(fd.get("business_id")),
    start_date: nn(fd.get("start_date")), end_date: nn(fd.get("end_date")), budget: num(fd.get("budget")), is_private: category === "family",
  });
  if (error) throw new Error(error.message);
  refresh();
}

export async function updateProject(fd: FormData) {
  const { supabase } = await requireUser();
  const { error } = await supabase.from("projects").update({
    status: String(fd.get("status")), risks: nn(fd.get("risks")), notes: nn(fd.get("notes")), budget: num(fd.get("budget")), end_date: nn(fd.get("end_date")),
  }).eq("id", String(fd.get("id")));
  if (error) throw new Error(error.message);
  refresh();
}

export async function addProjectMilestone(fd: FormData) {
  const { supabase } = await requireUser();
  const title = String(fd.get("title") ?? "").trim();
  if (!title) return;
  const { data: p } = await supabase.from("projects").select("is_private").eq("id", String(fd.get("project_id"))).single();
  const { error } = await supabase.from("milestones").insert({ project_id: String(fd.get("project_id")), title, due_date: nn(fd.get("due_date")), is_private: p?.is_private ?? false });
  if (error) throw new Error(error.message);
  refresh();
}

export async function toggleProjectMilestone(id: string, done: boolean) {
  const { supabase } = await requireUser();
  await supabase.from("milestones").update({ status: done ? "done" : "todo", completed_at: done ? new Date().toISOString() : null }).eq("id", id);
  refresh();
}
