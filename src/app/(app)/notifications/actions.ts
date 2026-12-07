"use server";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/supabase/server";

export async function saveSchedule(fd: FormData) {
  const { supabase } = await requireUser();
  const channels = ["push", "email"].filter((c) => fd.get(c) === "on");
  const { error } = await supabase.from("notification_schedules").update({ enabled: fd.get("enabled") === "on", channels }).eq("id", String(fd.get("id")));
  if (error) throw new Error(error.message);
  revalidatePath("/notifications");
}

export async function saveDeadlineSettings(fd: FormData) {
  const { supabase, user } = await requireUser();
  const days = [7, 3, 1, 0].filter((d) => fd.get(`d${d}`) === "on");
  const channels = ["push", "email"].filter((c) => fd.get(c) === "on");
  const { error } = await supabase.from("deadline_alert_settings").upsert({ owner_id: user!.id, days_before: days, channels, overdue_daily: fd.get("overdue") === "on" });
  if (error) throw new Error(error.message);
  revalidatePath("/notifications");
}
