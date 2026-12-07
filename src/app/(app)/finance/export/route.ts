import { NextResponse } from "next/server";
import { requireUser } from "@/lib/supabase/server";

const esc = (v: unknown) => {
  const s = v === null || v === undefined ? "" : String(v);
  return /[",\n]/.test(s) || /^[=+\-@]/.test(s) ? `"${s.replace(/^([=+\-@])/, "'$1").replace(/"/g, '""')}"` : s;
};

export async function GET(request: Request) {
  const { supabase, user } = await requireUser();
  if (!user) return new NextResponse("Unauthorised", { status: 401 });
  const month = new URL(request.url).searchParams.get("month") ?? "";
  if (!/^\d{4}-\d{2}$/.test(month)) return new NextResponse("Bad month", { status: 400 });
  const end = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).toISOString().slice(0, 10);
  const { data } = await supabase.from("fin_transactions")
    .select("txn_date, kind, amount, description, payment_method, fin_categories(name), fin_accounts(name)")
    .gte("txn_date", `${month}-01`).lte("txn_date", end).order("txn_date");
  const rows = [["Date", "Type", "Category", "Account", "Payment method", "Description", "Amount (GHS)"]];
  for (const t of data ?? []) {
    const r = t as unknown as { txn_date: string; kind: string; amount: number; description: string | null; payment_method: string | null; fin_categories: { name: string } | null; fin_accounts: { name: string } | null };
    rows.push([r.txn_date, r.kind, r.fin_categories?.name ?? "", r.fin_accounts?.name ?? "", r.payment_method ?? "", r.description ?? "", String(r.amount)]);
  }
  const csv = "﻿" + rows.map((r) => r.map(esc).join(",")).join("\r\n");
  return new NextResponse(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="personal-finance-${month}.csv"`, "Cache-Control": "no-store" } });
}
