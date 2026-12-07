"use server";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/supabase/server";

const nn = (v: FormDataEntryValue | null) => (v === null || v === "" ? null : String(v));
const num = (v: FormDataEntryValue | null) => (v === null || v === "" ? null : Number(v));
const refresh = () => revalidatePath("/family");

export async function addMember(fd: FormData) {
  const { supabase } = await requireUser();
  const name = String(fd.get("name") ?? "").trim();
  if (!name) return;
  const { error } = await supabase.from("family_members").insert({
    name, relationship: nn(fd.get("relationship")), date_of_birth: nn(fd.get("date_of_birth")), school: nn(fd.get("school")),
  });
  if (error) throw new Error(error.message);
  refresh();
}

export async function addRecord(fd: FormData) {
  const { supabase } = await requireUser();
  const title = String(fd.get("title") ?? "").trim();
  if (!title) return;
  const { error } = await supabase.from("family_records").insert({
    category: String(fd.get("category")), title, record_date: nn(fd.get("record_date")), amount: num(fd.get("amount")),
    member_id: nn(fd.get("member_id")), status: nn(fd.get("status")), notes: nn(fd.get("notes")),
    follow_up: nn(fd.get("follow_up")), follow_up_date: nn(fd.get("follow_up_date")),
  });
  if (error) throw new Error(error.message);
  refresh();
}

export async function addWelfare(fd: FormData) {
  const { supabase } = await requireUser();
  const title = String(fd.get("title") ?? "").trim();
  if (!title) return;
  const { error } = await supabase.from("child_welfare_entries").insert({
    member_id: nn(fd.get("member_id")), entry_type: String(fd.get("entry_type")), entry_date: String(fd.get("entry_date")),
    amount: num(fd.get("amount")), title, notes: nn(fd.get("notes")), follow_up: nn(fd.get("follow_up")),
  });
  if (error) throw new Error(error.message);
  refresh();
}

export async function addLegal(fd: FormData) {
  const { supabase } = await requireUser();
  const title = String(fd.get("title") ?? "").trim();
  if (!title) return;
  const { error } = await supabase.from("legal_matters").insert({
    title, advisor: nn(fd.get("advisor")), advice_received: nn(fd.get("advice_received")),
    outstanding_matters: nn(fd.get("outstanding_matters")), milestone_date: nn(fd.get("milestone_date")),
    status: nn(fd.get("status")) ?? "open", notes: nn(fd.get("notes")),
  });
  if (error) throw new Error(error.message);
  refresh();
}
