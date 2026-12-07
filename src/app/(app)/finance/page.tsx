import Link from "next/link";
import clsx from "clsx";
import { AlertTriangle } from "lucide-react";
import { requireUser } from "@/lib/supabase/server";
import { fmtDate, fmtGHS, todayISO } from "@/lib/format";
import { loadFinance } from "@/lib/finance";
import { BasisTag, Empty, PageHeader, ProgressBar } from "@/components/ui";
import { addAccount, addDebt, addSnapshot, addTransaction, setBudget, updateSavingsGoal } from "./actions";
import { DeleteTxn } from "./DeleteTxn";
import { WorkbookImport } from "./WorkbookImport";

export const dynamic = "force-dynamic";
export const metadata = { title: "Personal Finance" };

const TABS = [["overview", "Overview"], ["transactions", "Transactions"], ["budget", "Budget"], ["debts", "Debts"], ["savings", "Savings"], ["accounts", "Accounts & opening balance"], ["import", "Update from workbook"]] as const;
const METHODS = ["Mobile money", "Bank transfer", "Cash", "Card", "Cheque", "Other"];

export default async function FinancePage({ searchParams }: { searchParams: Promise<{ tab?: string; month?: string }> }) {
  const sp = await searchParams;
  const tab = TABS.some(([k]) => k === sp.tab) ? sp.tab! : "overview";
  const today = todayISO();
  const month = /^\d{4}-\d{2}$/.test(sp.month ?? "") ? sp.month! : today.slice(0, 7);
  const monthStart = `${month}-01`;
  const monthEnd = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).toISOString().slice(0, 10);
  const { supabase } = await requireUser();
  const f = await loadFinance(supabase, monthStart, monthEnd);
  const catName = (id: string | null) => f.categories.find((c) => c.id === id)?.name ?? "—";
  const prevMonth = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 2, 1)).toISOString().slice(0, 7);
  const nextMonth = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 1)).toISOString().slice(0, 7);
  const q = (t: string, m = month) => `/finance?tab=${t}&month=${m}`;
  const cashAfterCommitments = f.month.income - f.month.expense - f.month.debt;
  const overCommitted = f.transactions.length > 0 && f.plannedAllocations > cashAfterCommitments;

  return (
    <div className="space-y-5">
      <PageHeader title="Personal Finance" subtitle="Personal money only. Business revenue counts only when transferred to you.">
        <div className="flex items-center gap-2 text-sm">
          <Link href={q(tab, prevMonth)} className="btn-ghost !px-2 !py-1">‹</Link>
          <span className="font-semibold">{fmtDate(monthStart, "MMMM yyyy")}</span>
          <Link href={q(tab, nextMonth)} className="btn-ghost !px-2 !py-1">›</Link>
        </div>
      </PageHeader>

      <nav className="flex gap-1 overflow-x-auto border-b border-slate-200 dark:border-navy-800">
        {TABS.map(([k, l]) => (
          <Link key={k} href={q(k)} className={clsx("whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium", k === tab ? "border-accent-500 text-navy-900 dark:text-white" : "border-transparent text-slate-500")}>{l}</Link>
        ))}
      </nav>

      {!f.openingDone && (
        <div className="flex items-start gap-3 rounded-xl border border-navy-200 bg-navy-50 p-4 text-sm dark:border-navy-700 dark:bg-navy-900">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-accent-500" />
          <div>
            <b>Opening-balance exercise due 15 January 2027.</b> Record each bank, mobile money and cash account with its verified balance, and every debt with its verified January balance. Debt-reduction and net-worth figures start from these numbers.{" "}
            <Link href={q("accounts")} className="text-navy-600 underline dark:text-accent-400">Start now</Link>
          </div>
        </div>
      )}

      {overCommitted && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
          <b>Planned savings exceed available cash flow.</b> This month you have {fmtGHS(cashAfterCommitments)} left after expenses and debt service, but your planned allocations total {fmtGHS(f.plannedAllocations)}. Consider adjusting them on the Savings tab.
        </div>
      )}

      {tab === "import" && (
        <div className="space-y-4">
          <WorkbookImport />
          <div className="card">
            <h2 className="mb-2 font-semibold">Import history</h2>
            {f.imports.length ? (
              <ul className="space-y-1 text-sm">
                {f.imports.map((i) => (
                  <li key={i.id} className="flex flex-wrap justify-between gap-2">
                    <span>{fmtDate(i.imported_at.slice(0, 10))} · {i.file_name ?? "workbook"}</span>
                    <span className="text-slate-500">{i.rows_added} added, {i.rows_updated} updated · latest entry {i.latest_txn_date ? fmtDate(i.latest_txn_date) : "—"}</span>
                  </li>
                ))}
              </ul>
            ) : <Empty>No workbook imports yet.</Empty>}
          </div>
        </div>
      )}

      {tab === "overview" && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Kpi label="Income" v={f.month.income} />
            <Kpi label="Expenditure" v={f.month.expense} />
            <Kpi label="Debt service" v={f.month.debt} />
            <Kpi label="Savings + investments" v={f.month.savings + f.month.investment} />
            <Kpi label="Surplus / (deficit)" v={f.surplus} tone={f.surplus < 0 ? "red" : "green"} />
            <Kpi label="Cash balances" v={f.cash} note={f.accounts.length ? "latest verified" : "no accounts yet"} />
            <Kpi label="Debt balance" v={f.debtBalance} note={f.debtReductionPct !== null ? `${f.debtReductionPct.toFixed(1)}% reduced · target 15%` : "set opening balances"} />
            <Kpi label="Net worth" v={f.netWorth} note="cash + investments + assets − debt" />
          </div>
          <div className="grid gap-6 lg:grid-cols-2">
            <section className="card">
              <div className="mb-3 flex items-center justify-between"><h2 className="card-title">Emergency fund</h2><BasisTag basis="actual" /></div>
              {f.emergencyTarget ? (
                <>
                  <div className="mb-1 flex justify-between text-sm"><span>{fmtGHS(f.emergency?.saved ?? 0)} saved</span><span className="text-slate-500">target {fmtGHS(f.emergencyTarget)}</span></div>
                  <ProgressBar value={((f.emergency?.saved ?? 0) / f.emergencyTarget) * 100} color="#16a34a" />
                  <p className="mt-2 text-xs text-slate-500">Target is three months of essential expenditure ({fmtGHS(f.essentialMonthly)} a month, from your recorded essential spending).</p>
                </>
              ) : <Empty>The target is three months of essential spending. It will be calculated once you record essential expenses.</Empty>}
            </section>
            <section className="card">
              <div className="mb-3 flex items-center justify-between"><h2 className="card-title">Debt reduction</h2><BasisTag basis="actual" /></div>
              {f.debtOpening ? (
                <>
                  <div className="mb-1 flex justify-between text-sm"><span>{(f.debtReductionPct ?? 0).toFixed(1)}% reduced</span><span className="text-slate-500">goal 15% of {fmtGHS(f.debtOpening)}</span></div>
                  <ProgressBar value={((f.debtReductionPct ?? 0) / 15) * 100} color="#16a34a" />
                </>
              ) : <Empty>Add your debts with verified January 2027 balances on the Debts tab.</Empty>}
            </section>
          </div>
          <section className="card">
            <div className="mb-3 flex items-center justify-between"><h2 className="card-title">August 2026 reference figures</h2><BasisTag basis="historical_reference" /></div>
            <p className="mb-3 text-xs text-slate-500">For comparison only. These are not current balances and are not used in any calculation. Revalidate in January 2027.</p>
            <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
              {f.refs.map((r) => <div key={r.id}><dt className="text-xs text-slate-500">{r.label}</dt><dd className="tabular-nums text-slate-500">{fmtGHS(Number(r.amount))}</dd></div>)}
            </dl>
          </section>
        </div>
      )}

      {tab === "transactions" && (
        <div className="grid gap-6 lg:grid-cols-3">
          <section className="card lg:order-2">
            <h2 className="card-title mb-3">Record a transaction</h2>
            <form action={addTransaction} className="space-y-2 text-sm">
              <input name="txn_date" type="date" required defaultValue={today} className="input" aria-label="Date" />
              <select name="kind" className="input" aria-label="Type" defaultValue="expense">
                <option value="expense">Expense</option><option value="income">Income</option><option value="debt_service">Debt repayment</option>
                <option value="savings">Savings contribution</option><option value="investment">Investment contribution</option><option value="transfer">Transfer between my accounts</option>
              </select>
              <input name="amount" type="number" step="0.01" min="0.01" required placeholder="Amount (GHS)" className="input" />
              <select name="category_id" className="input" aria-label="Category" defaultValue="">
                <option value="">Category…</option>
                {f.categories.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.kind.replace("_", " ")})</option>)}
              </select>
              <select name="account_id" className="input" aria-label="Account" defaultValue="">
                <option value="">Account…</option>
                {f.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
              <select name="payment_method" className="input" aria-label="Payment method" defaultValue="Mobile money">
                {METHODS.map((m) => <option key={m}>{m}</option>)}
              </select>
              <input name="description" placeholder="Description" className="input" />
              <details className="rounded-lg bg-slate-50 p-2 dark:bg-navy-950">
                <summary className="cursor-pointer text-xs text-slate-500">Link to debt, savings goal or business transfer</summary>
                <div className="mt-2 space-y-2">
                  <select name="debt_id" className="input" aria-label="Debt" defaultValue=""><option value="">Debt…</option>{f.debtList.map((d) => <option key={d.id} value={d.id}>{d.lender}</option>)}</select>
                  <select name="savings_goal_id" className="input" aria-label="Savings goal" defaultValue=""><option value="">Savings goal…</option>{f.savingsGoals.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select>
                  <select name="from_business_id" className="input" aria-label="Transferred from business" defaultValue=""><option value="">Money transferred to me from…</option>{f.businesses.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select>
                  <label className="flex items-center gap-2 text-xs"><input type="checkbox" name="is_family_support" className="accent-orange-500" />Family support</label>
                </div>
              </details>
              <button className="btn-primary w-full">Save</button>
            </form>
          </section>
          <section className="card lg:col-span-2 lg:order-1">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="card-title">{fmtDate(monthStart, "MMMM yyyy")}</h2>
              <a href={`/finance/export?month=${month}`} className="text-sm text-navy-600 underline dark:text-accent-400">Export CSV</a>
            </div>
            {f.transactions.length ? (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="text-left text-xs text-slate-500"><tr><th className="py-2">Date</th><th>Description</th><th>Category</th><th>Method</th><th className="text-right">Amount</th><th /></tr></thead>
                  <tbody>
                    {f.transactions.map((t) => (
                      <tr key={t.id} className="border-t border-slate-100 dark:border-navy-800">
                        <td className="py-2 whitespace-nowrap">{fmtDate(t.txn_date, "d MMM")}</td>
                        <td>{t.description ?? "—"}{t.from_business_id && <span className="ml-1 text-xs text-slate-500">(from business)</span>}</td>
                        <td className="text-slate-500">{catName(t.category_id)}</td>
                        <td className="text-slate-500">{t.payment_method}</td>
                        <td className={clsx("text-right tabular-nums", t.kind === "income" || t.flow === "in" ? "text-emerald-600" : "")}>{t.kind === "income" || t.flow === "in" ? "+" : "−"}{fmtGHS(Number(t.amount))}</td>
                        <td className="text-right"><DeleteTxn id={t.id} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <Empty>No transactions this month.</Empty>}
          </section>
        </div>
      )}

      {tab === "budget" && (
        <section className="card">
          <h2 className="card-title mb-3">Budget by category · {fmtDate(monthStart, "MMMM yyyy")}</h2>
          <ul className="space-y-3">
            {f.byCategory.map((c) => {
              const budget = c.monthly_budget ? Number(c.monthly_budget) : null;
              return (
                <li key={c.id} className="grid items-center gap-2 sm:grid-cols-[1fr_auto]">
                  <div>
                    <div className="mb-1 flex justify-between text-sm"><span>{c.name}{c.is_essential && <span className="ml-1 text-xs text-slate-400">essential</span>}</span>
                      <span className={clsx("tabular-nums", budget && c.spent > budget && "font-semibold text-red-600")}>{fmtGHS(c.spent)}{budget ? ` / ${fmtGHS(budget)}` : ""}</span></div>
                    {budget ? <ProgressBar value={(c.spent / budget) * 100} color={c.spent > budget ? "#dc2626" : "#1a2f68"} /> : null}
                  </div>
                  <form action={setBudget} className="flex gap-1">
                    <input type="hidden" name="id" value={c.id} />
                    <input name="monthly_budget" type="number" step="1" defaultValue={budget ?? ""} placeholder="Budget" className="input !w-28 !py-1" aria-label={`Monthly budget for ${c.name}`} />
                    <button className="btn-ghost !px-2 !py-1 text-xs">Set</button>
                  </form>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {tab === "debts" && (
        <div className="grid gap-6 lg:grid-cols-3">
          <section className="card lg:col-span-2">
            <h2 className="card-title mb-3">Debt register</h2>
            {f.debtList.length ? (
              <ul className="divide-y divide-slate-100 dark:divide-navy-800">
                {f.debtList.map((d) => (
                  <li key={d.id} className="py-3">
                    <div className="flex justify-between text-sm"><b>{d.lender}</b><span className="tabular-nums">{fmtGHS(d.balance)}</span></div>
                    <div className="text-xs text-slate-500">
                      Opening {fmtGHS(d.opening_balance)} on {fmtDate(d.opening_balance_date)} · repaid {fmtGHS(d.paid)}
                      {d.monthly_payment && ` · ${fmtGHS(Number(d.monthly_payment))} a month`}{d.payment_day && ` on day ${d.payment_day}`}
                      {d.interest_rate && ` · ${d.interest_rate}% interest`}{d.end_date && ` · ends ${fmtDate(d.end_date)}`}
                    </div>
                    {d.opening_balance && <div className="mt-1"><ProgressBar value={(d.paid / Number(d.opening_balance)) * 100} color="#16a34a" /></div>}
                  </li>
                ))}
              </ul>
            ) : <Empty>No debts recorded. Add each loan with its verified January 2027 balance.</Empty>}
            <p className="mt-3 text-xs text-slate-500">Balances reduce by the repayments you record (Transactions → Debt repayment → link to the debt). Interest is not modelled separately, so confirm balances with lenders periodically.</p>
          </section>
          <section className="card">
            <h2 className="card-title mb-3">Add a debt</h2>
            <form action={addDebt} className="space-y-2 text-sm">
              <input name="lender" required placeholder="Lender" className="input" />
              <input name="description" placeholder="Description" className="input" />
              <input name="opening_balance" type="number" step="0.01" placeholder="Verified opening balance (GHS)" className="input" />
              <input name="opening_balance_date" type="date" defaultValue="2027-01-01" className="input" aria-label="Opening balance date" />
              <input name="monthly_payment" type="number" step="0.01" placeholder="Monthly repayment" className="input" />
              <div className="flex gap-2">
                <input name="payment_day" type="number" min={1} max={31} placeholder="Payment day" className="input" />
                <input name="interest_rate" type="number" step="0.01" placeholder="Interest %" className="input" />
              </div>
              <input name="end_date" type="date" className="input" aria-label="Final repayment date" />
              <button className="btn-primary w-full">Add debt</button>
            </form>
          </section>
        </div>
      )}

      {tab === "savings" && (
        <section className="card">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="card-title">Savings goals &amp; monthly allocations</h2>
            <span className="text-sm">Planned total <b>{fmtGHS(f.plannedAllocations)}</b> a month</span>
          </div>
          <ul className="divide-y divide-slate-100 dark:divide-navy-800">
            {f.savingsGoals.map((g) => (
              <li key={g.id} className="grid gap-3 py-3 sm:grid-cols-[1fr_auto]">
                <div>
                  <div className="text-sm font-medium">{g.name}{g.is_private && <span className="ml-1 text-xs text-slate-400">private</span>}</div>
                  <div className="text-xs text-slate-500">Suggested {fmtGHS(g.monthly_min)}–{fmtGHS(g.monthly_max)} · saved this month {fmtGHS(g.thisMonth)} · total {fmtGHS(g.saved)}</div>
                  {g.planned_monthly ? <div className="mt-1 max-w-sm"><ProgressBar value={(g.thisMonth / Number(g.planned_monthly)) * 100} /></div> : null}
                </div>
                <form action={updateSavingsGoal} className="flex items-center gap-1">
                  <input type="hidden" name="id" value={g.id} />
                  <input name="planned_monthly" type="number" step="10" defaultValue={g.planned_monthly ?? ""} className="input !w-28 !py-1" aria-label={`Planned monthly for ${g.name}`} />
                  <input name="target_amount" type="number" step="100" defaultValue={g.target_amount ?? ""} placeholder="Target" className="input !w-28 !py-1" aria-label={`Target for ${g.name}`} />
                  <button className="btn-ghost !px-2 !py-1 text-xs">Save</button>
                </form>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-slate-500">Allocations are adjustable. You&apos;ll be warned when they exceed what&apos;s left after expenses and debt service.</p>
        </section>
      )}

      {tab === "accounts" && (
        <div className="grid gap-6 lg:grid-cols-3">
          <section className="card lg:col-span-2">
            <h2 className="card-title mb-3">Bank, mobile money &amp; cash accounts</h2>
            {f.accounts.length ? (
              <ul className="divide-y divide-slate-100 dark:divide-navy-800">
                {f.accounts.map((a) => (
                  <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                    <div>
                      <div className="text-sm font-medium">{a.name} <span className="text-xs capitalize text-slate-500">{a.kind.replace("_", " ")}{a.institution && ` · ${a.institution}`}</span></div>
                      <div className="text-xs text-slate-500">{a.balance !== null ? `${fmtGHS(a.balance)} on ${fmtDate(a.as_of)}` : "No balance recorded"} {a.opening_verified ? "· opening verified" : "· opening not verified"}</div>
                    </div>
                    <form action={addSnapshot} className="flex gap-1">
                      <input type="hidden" name="account_id" value={a.id} />
                      <input name="as_of" type="date" defaultValue={today} className="input !w-36 !py-1" aria-label="Balance date" />
                      <input name="balance" type="number" step="0.01" required placeholder="Balance" className="input !w-28 !py-1" aria-label="Balance" />
                      <button className="btn-ghost !px-2 !py-1 text-xs">Record</button>
                    </form>
                  </li>
                ))}
              </ul>
            ) : <Empty>No accounts yet. Add each account with its verified opening balance.</Empty>}
          </section>
          <section className="card">
            <h2 className="card-title mb-3">Add an account</h2>
            <form action={addAccount} className="space-y-2 text-sm">
              <input name="name" required placeholder="e.g. GCB current, MTN MoMo" className="input" />
              <select name="kind" className="input" aria-label="Type" defaultValue="bank">
                <option value="bank">Bank</option><option value="mobile_money">Mobile money</option><option value="cash">Cash</option>
                <option value="savings">Savings</option><option value="emergency_fund">Emergency fund</option><option value="investment">Investment</option>
              </select>
              <input name="institution" placeholder="Institution" className="input" />
              <input name="opening_balance" type="number" step="0.01" placeholder="Opening balance (GHS)" className="input" />
              <input name="opening_balance_date" type="date" defaultValue="2027-01-01" className="input" aria-label="Opening balance date" />
              <label className="flex items-center gap-2"><input type="checkbox" name="opening_verified" className="accent-orange-500" />I have verified this balance against a statement</label>
              <button className="btn-primary w-full">Add account</button>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}

function Kpi({ label, v, note, tone }: { label: string; v: number | null; note?: string; tone?: "red" | "green" }) {
  return (
    <div className="card !p-4">
      <div className="text-xs text-slate-500">{label}</div>
      <div className={clsx("mt-1 text-xl font-bold tabular-nums", tone === "red" && "text-red-600", tone === "green" && "text-emerald-600")}>{fmtGHS(v)}</div>
      {note && <div className="text-[11px] text-slate-400">{note}</div>}
    </div>
  );
}
