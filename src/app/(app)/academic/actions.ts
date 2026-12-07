"use server";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/supabase/server";

const nn = (v: FormDataEntryValue | null) => (v === null || v === "" ? null : String(v));

export async function addResearch(formData: FormData) {
  const { supabase } = await requireUser();
  const title = String(formData.get("title") ?? "").trim();
  if (!title) return;
  const { data: g } = await supabase.from("goals").select("id").eq("code", "G2").maybeSingle();
  const { error } = await supabase.from("research_outputs").insert({
    title, goal_id: g?.id ?? null, stage: String(formData.get("stage") || "idea"),
    target_journal: nn(formData.get("target_journal")), target_submission_date: nn(formData.get("target_submission_date")),
    coauthors: nn(formData.get("coauthors")),
  });
  if (error) throw new Error(error.message);
  revalidatePath("/academic");
}

export async function setStage(id: string, stage: string) {
  const { supabase } = await requireUser();
  const patch: Record<string, unknown> = { stage, updated_at: new Date().toISOString() };
  if (stage === "submitted") patch.submitted_on = new Date().toISOString().slice(0, 10);
  const { error } = await supabase.from("research_outputs").update(patch).eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/academic");
}

export async function addCareerRecord(formData: FormData) {
  const { supabase } = await requireUser();
  const title = String(formData.get("title") ?? "").trim();
  if (!title) return;
  const { error } = await supabase.from("career_records").insert({
    title, kind: String(formData.get("kind") || "other"), record_date: nn(formData.get("record_date")),
    organisation: nn(formData.get("organisation")), description: nn(formData.get("description")),
  });
  if (error) throw new Error(error.message);
  revalidatePath("/academic");
}
