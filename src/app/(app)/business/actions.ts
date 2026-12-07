"use server";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/supabase/server";

const nn = (v: FormDataEntryValue | null) => (v === null || v === "" ? null : String(v));
const num = (v: FormDataEntryValue | null) => (v === null || v === "" ? null : Number(v));
function refresh() { revalidatePath("/business"); revalidatePath("/"); }

export async function addBizTxn(fd: FormData) {
  const { supabase } = await requireUser();
  const amount = Number(fd.get("amount"));
  if (!(amount > 0)) throw new Error("Amount must be greater than zero.");
  const { error } = await supabase.from("biz_transactions").insert({
    business_id: String(fd.get("business_id")), txn_date: String(fd.get("txn_date")), kind: String(fd.get("kind")),
    stream: nn(fd.get("stream")), amount, description: nn(fd.get("description")), payment_method: nn(fd.get("payment_method")),
    employee_id: nn(fd.get("employee_id")), customer_id: nn(fd.get("customer_id")),
    scope: String(fd.get("scope") || "company"),
  });
  if (error) throw new Error(error.message);
  refresh();
}

export async function deleteBizTxn(id: string) {
  const { supabase } = await requireUser();
  await supabase.from("biz_transactions").delete().eq("id", id);
  refresh();
}

export async function addEmployee(fd: FormData) {
  const { supabase } = await requireUser();
  const full_name = String(fd.get("full_name") ?? "").trim();
  if (!full_name) return;
  const { error } = await supabase.from("biz_employees").insert({
    business_id: String(fd.get("business_id")), full_name, role: nn(fd.get("role")), phone: nn(fd.get("phone")),
    base_pay: num(fd.get("base_pay")), incentive_scheme: nn(fd.get("incentive_scheme")), start_date: nn(fd.get("start_date")),
  });
  if (error) throw new Error(error.message);
  refresh();
}

export async function addCustomer(fd: FormData) {
  const { supabase } = await requireUser();
  const name = String(fd.get("name") ?? "").trim();
  if (!name) return;
  const { error } = await supabase.from("biz_customers").insert({
    business_id: String(fd.get("business_id")), name, phone: nn(fd.get("phone")), location: nn(fd.get("location")),
    plan: nn(fd.get("plan")), balance_owed: num(fd.get("balance_owed")) ?? 0,
  });
  if (error) throw new Error(error.message);
  refresh();
}

export async function addBalanceItem(fd: FormData) {
  const { supabase } = await requireUser();
  const name = String(fd.get("name") ?? "").trim();
  if (!name) return;
  const { error } = await supabase.from("biz_balance_items").insert({
    business_id: String(fd.get("business_id")), kind: String(fd.get("kind")), name, amount: Number(fd.get("amount")),
    as_of: String(fd.get("as_of")), notes: nn(fd.get("notes")),
  });
  if (error) throw new Error(error.message);
  refresh();
}

export async function updateProfile(fd: FormData) {
  const { supabase } = await requireUser();
  const { error } = await supabase.from("businesses").update({
    objectives: nn(fd.get("objectives")), registration_status: nn(fd.get("registration_status")),
  }).eq("id", String(fd.get("business_id")));
  if (error) throw new Error(error.message);
  refresh();
}
