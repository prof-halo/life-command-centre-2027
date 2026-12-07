"use server";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/supabase/server";

const nn = (v: FormDataEntryValue | null) => (v === null || v === "" ? null : String(v));
const num = (v: FormDataEntryValue | null) => (v === null || v === "" ? null : Number(v));
function refresh() { revalidatePath("/finance"); revalidatePath("/"); }

export async function addAccount(fd: FormData) {
  const { supabase } = await requireUser();
  const name = String(fd.get("name") ?? "").trim();
  if (!name) return;
  const opening = num(fd.get("opening_balance"));
  const date = nn(fd.get("opening_balance_date"));
  const verified = fd.get("opening_verified") === "on";
  const { data, error } = await supabase.from("fin_accounts").insert({
    name, kind: String(fd.get("kind") || "bank"), institution: nn(fd.get("institution")),
    opening_balance: opening, opening_balance_date: date, opening_verified: verified,
  }).select("id").single();
  if (error) throw new Error(error.message);
  if (opening !== null && date) await supabase.from("fin_balance_snapshots").insert({ account_id: data.id, as_of: date, balance: opening, verified });
  refresh();
}

export async function addSnapshot(fd: FormData) {
  const { supabase } = await requireUser();
  const { error } = await supabase.from("fin_balance_snapshots").upsert({
    account_id: String(fd.get("account_id")), as_of: String(fd.get("as_of")), balance: Number(fd.get("balance")), verified: true,
  }, { onConflict: "account_id,as_of" });
  if (error) throw new Error(error.message);
  refresh();
}

export async function addTransaction(fd: FormData) {
  const { supabase } = await requireUser();
  const kind = String(fd.get("kind"));
  const amount = Number(fd.get("amount"));
  if (!(amount > 0)) throw new Error("Amount must be greater than zero.");
  const fromBusiness = nn(fd.get("from_business_id"));
  if (fromBusiness && kind !== "income") throw new Error("Only income can come from a business transfer.");
  const { error } = await supabase.from("fin_transactions").insert({
    txn_date: String(fd.get("txn_date")), kind, amount,
    category_id: nn(fd.get("category_id")), account_id: nn(fd.get("account_id")),
    description: nn(fd.get("description")), payment_method: nn(fd.get("payment_method")),
    from_business_id: fromBusiness, debt_id: nn(fd.get("debt_id")), savings_goal_id: nn(fd.get("savings_goal_id")),
    is_family_support: fd.get("is_family_support") === "on",
  });
  if (error) throw new Error(error.message);
  refresh();
}

export async function deleteTransaction(id: string) {
  const { supabase } = await requireUser();
  await supabase.from("fin_transactions").delete().eq("id", id);
  refresh();
}

export async function addDebt(fd: FormData) {
  const { supabase } = await requireUser();
  const lender = String(fd.get("lender") ?? "").trim();
  if (!lender) return;
  const { error } = await supabase.from("fin_debts").insert({
    lender, description: nn(fd.get("description")), principal: num(fd.get("principal")),
    opening_balance: num(fd.get("opening_balance")), opening_balance_date: nn(fd.get("opening_balance_date")),
    interest_rate: num(fd.get("interest_rate")), monthly_payment: num(fd.get("monthly_payment")),
    payment_day: num(fd.get("payment_day")), end_date: nn(fd.get("end_date")),
  });
  if (error) throw new Error(error.message);
  refresh();
}

export async function updateSavingsGoal(fd: FormData) {
  const { supabase } = await requireUser();
  const { error } = await supabase.from("fin_savings_goals").update({
    planned_monthly: num(fd.get("planned_monthly")), target_amount: num(fd.get("target_amount")),
  }).eq("id", String(fd.get("id")));
  if (error) throw new Error(error.message);
  refresh();
}

export async function setBudget(fd: FormData) {
  const { supabase } = await requireUser();
  await supabase.from("fin_categories").update({ monthly_budget: num(fd.get("monthly_budget")) }).eq("id", String(fd.get("id")));
  refresh();
}
