"use client";
// Reads the financial tracker workbook in the browser (the file never leaves the
// device) and adds new or changed rows to the app. Re-running is safe: rows are
// matched by the workbook's Transaction ID / Debt ID / Investment ID.
import { useState } from "react";
import { useRouter } from "next/navigation";
import { FileSpreadsheet, Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type Result = { read: number; added: number; updated: number; unchanged: number; skipped: number; latest: string | null };

export function WorkbookImport() {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run(file: File) {
    setError(null); setResult(null);
    try {
      setBusy("Reading the workbook…");
      const { CATEGORY_KIND, readWorkbook } = await import("@/lib/workbook");
      const wb = await readWorkbook(await file.arrayBuffer());
      if (!wb.transactions.length) throw new Error("No ledger rows found. Is this the tracker with a “PF Ledger” sheet?");
      const sb = createClient();
      const { data: { user } } = await sb.auth.getUser();
      if (!user) throw new Error("Please sign in again.");
      const owner = user.id;

      setBusy("Matching categories and accounts…");
      const [cats, accs, biz] = await Promise.all([
        sb.from("fin_categories").select("id, name"), sb.from("fin_accounts").select("id, name"), sb.from("businesses").select("id, name"),
      ]);
      const catNames = new Set((cats.data ?? []).map((c) => c.name));
      const newCats = [...new Set(wb.transactions.map((t) => t.category))].filter((c) => !catNames.has(c));
      if (newCats.length) {
        const { error } = await sb.from("fin_categories").insert(newCats.map((name) => ({ owner_id: owner, name, kind: CATEGORY_KIND[name] ?? "expense" })));
        if (error) throw error;
      }
      const accNames = new Set((accs.data ?? []).map((a) => a.name));
      const newAccs = wb.accounts.filter((a) => !accNames.has(a.name));
      if (newAccs.length) {
        const { error } = await sb.from("fin_accounts").insert(newAccs.map((a) => ({ owner_id: owner, ...a })));
        if (error) throw error;
      }
      const [cats2, accs2] = await Promise.all([sb.from("fin_categories").select("id, name"), sb.from("fin_accounts").select("id, name")]);
      const catId = new Map((cats2.data ?? []).map((c) => [c.name, c.id]));
      const accId = new Map((accs2.data ?? []).map((a) => [a.name, a.id]));
      const bizId = new Map((biz.data ?? []).map((b) => [b.name, b.id]));

      const rows = wb.transactions.map((t) => {
        const b = t.business ? bizId.get(t.business) ?? null : null;
        return {
          owner_id: owner, txn_date: t.txn_date, kind: t.kind, flow: t.flow, category_id: catId.get(t.category) ?? null,
          account_id: t.account ? accId.get(t.account) ?? null : null, amount: t.amount, description: t.description,
          payment_method: t.payment_method, scope: t.scope, business_id: b, from_business_id: t.kind === "income" ? b : null,
          is_family_support: t.category === "Household support", source: "workbook", external_ref: t.external_ref,
          is_historical: true, source_type: t.source_type, source_category: t.source_category,
        };
      });

      setBusy("Comparing with what's already in the app…");
      const existing = new Map<string, { id: string; sig: string }>();
      for (let from = 0; ; from += 1000) {
        const { data, error } = await sb.from("fin_transactions").select("id, external_ref, txn_date, amount, kind, category_id, description")
          .eq("source", "workbook").range(from, from + 999);
        if (error) throw error;
        for (const r of data ?? []) existing.set(r.external_ref, { id: r.id, sig: `${r.txn_date}|${Number(r.amount)}|${r.kind}|${r.category_id}|${r.description ?? ""}` });
        if (!data || data.length < 1000) break;
      }
      const toAdd = rows.filter((r) => !existing.has(r.external_ref));
      const toUpdate = rows.filter((r) => {
        const e = existing.get(r.external_ref);
        return e && e.sig !== `${r.txn_date}|${r.amount}|${r.kind}|${r.category_id}|${r.description ?? ""}`;
      });

      for (let i = 0; i < toAdd.length; i += 500) {
        setBusy(`Adding transactions ${i + 1}–${Math.min(i + 500, toAdd.length)} of ${toAdd.length}…`);
        const { error } = await sb.from("fin_transactions").insert(toAdd.slice(i, i + 500));
        if (error) throw error;
      }
      for (let i = 0; i < toUpdate.length; i++) {
        if (i % 20 === 0) setBusy(`Updating changed transactions (${i + 1} of ${toUpdate.length})…`);
        const r = toUpdate[i];
        const { error } = await sb.from("fin_transactions").update(r).eq("id", existing.get(r.external_ref)!.id);
        if (error) throw error;
      }

      setBusy("Updating debts and investments…");
      const [debts, assets] = await Promise.all([sb.from("fin_debts").select("id, external_ref"), sb.from("fin_assets").select("id, external_ref")]);
      const debtId = new Map((debts.data ?? []).filter((d) => d.external_ref).map((d) => [d.external_ref, d.id]));
      for (const d of wb.debts) {
        const description = d.description + (d.outstanding ? `. Workbook outstanding balance on ${wb.latest}: GHS ${d.outstanding.toLocaleString("en-GH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} (historical, not a verified opening balance)` : "");
        // Never touches opening_balance: that stays the verified January 2027 figure.
        const rec = { lender: d.lender, description, principal: d.principal, interest_rate: d.interest_rate,
          monthly_payment: d.monthly_payment ? Math.round(d.monthly_payment * 100) / 100 : null, start_date: d.start_date, end_date: d.end_date, is_active: d.is_active };
        const id = debtId.get(d.external_ref);
        const { error } = id ? await sb.from("fin_debts").update(rec).eq("id", id) : await sb.from("fin_debts").insert({ owner_id: owner, external_ref: d.external_ref, ...rec });
        if (error) throw error;
      }
      const assetId = new Map((assets.data ?? []).filter((a) => a.external_ref).map((a) => [a.external_ref, a.id]));
      for (const a of wb.assets) {
        const rec = { name: a.name, kind: a.kind, value: a.value, cost: a.cost !== null ? Math.round(a.cost * 100) / 100 : null, valued_on: a.valued_on, basis: "historical_reference" };
        const id = assetId.get(a.external_ref);
        const { error } = id ? await sb.from("fin_assets").update(rec).eq("id", id) : await sb.from("fin_assets").insert({ owner_id: owner, external_ref: a.external_ref, ...rec });
        if (error) throw error;
      }

      const res: Result = { read: rows.length, added: toAdd.length, updated: toUpdate.length, unchanged: rows.length - toAdd.length - toUpdate.length, skipped: wb.skipped, latest: wb.latest };
      await sb.from("fin_imports").insert({ owner_id: owner, file_name: file.name, rows_read: res.read, rows_added: res.added, rows_updated: res.updated, rows_skipped: res.skipped, latest_txn_date: res.latest });
      setResult(res);
      router.refresh();
    } catch (e) {
      setError((e as { message?: string }).message ?? String(e));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="card space-y-3">
      <div className="flex items-center gap-2 font-semibold"><FileSpreadsheet className="h-5 w-5 text-accent-500" /> Update from your Excel tracker</div>
      <p className="text-sm text-slate-600 dark:text-slate-300">
        Choose your latest <b>Personal Financial Tracker</b> workbook (.xlsm or .xlsx). It is read on this device. Only new or changed ledger rows are added,
        so you can do this as often as you like. Imported rows are marked as history: they never set your verified January 2027 opening balances.
      </p>
      <label className="btn-primary inline-flex cursor-pointer items-center gap-2">
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileSpreadsheet className="h-4 w-4" />}
        {busy ? "Working…" : "Choose workbook"}
        <input type="file" accept=".xlsm,.xlsx" className="hidden" disabled={!!busy}
          onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void run(f); }} />
      </label>
      {busy && <p className="text-sm text-slate-500">{busy}</p>}
      {error && <p className="text-sm text-red-600">Import stopped: {error}</p>}
      {result && (
        <p className="text-sm text-emerald-700 dark:text-emerald-400">
          Done. {result.read.toLocaleString()} ledger rows read: {result.added} added, {result.updated} updated, {result.unchanged} already up to date
          {result.skipped ? `, ${result.skipped} skipped (zero amount or no date)` : ""}. Latest entry: {result.latest ?? "—"}.
        </p>
      )}
    </div>
  );
}
