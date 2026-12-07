"use server";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/supabase/server";

export async function createEvent(formData: FormData) {
  const { supabase } = await requireUser();
  const title = String(formData.get("title") ?? "").trim();
  const date = String(formData.get("date") ?? "");
  if (!title || !date) return;
  const allDay = !formData.get("time");
  const time = String(formData.get("time") || "00:00");
  const endTime = String(formData.get("end_time") || "");
  // Africa/Accra is UTC+0 all year, so local wall time equals UTC.
  const starts_at = `${date}T${time}:00Z`;
  const ends_at = endTime ? `${date}T${endTime}:00Z` : null;
  const recurrence = String(formData.get("recurrence") || "") || null;
  const category = String(formData.get("category") || "personal");

  // Duplicate prevention: same title at the same start time.
  const { data: dup } = await supabase.from("calendar_events").select("id").eq("title", title).eq("starts_at", starts_at).maybeSingle();
  if (dup) return;
  const { error } = await supabase.from("calendar_events").insert({
    title, starts_at, ends_at, all_day: allDay, recurrence, category,
    description: String(formData.get("description") || "") || null,
    is_private: category === "family",
  });
  if (error) throw new Error(error.message);
  revalidatePath("/calendar");
}

export async function moveEvent(id: string, date: string) {
  const { supabase } = await requireUser();
  const { data: e } = await supabase.from("calendar_events").select("starts_at, milestone_id").eq("id", id).single();
  if (!e) return;
  const time = e.starts_at.slice(11, 19);
  await supabase.from("calendar_events").update({ starts_at: `${date}T${time}Z` }).eq("id", id);
  if (e.milestone_id) await supabase.from("milestones").update({ due_date: date }).eq("id", e.milestone_id);
  revalidatePath("/calendar");
  revalidatePath("/");
}

export async function deleteEvent(id: string) {
  const { supabase } = await requireUser();
  await supabase.from("calendar_events").delete().eq("id", id);
  revalidatePath("/calendar");
}
