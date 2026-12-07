import Link from "next/link";
import clsx from "clsx";
import { requireUser } from "@/lib/supabase/server";
import { fmtDate, fmtGHS, todayISO } from "@/lib/format";
import { BasisTag, Empty, PageHeader } from "@/components/ui";
import { addBalanceItem, addBizTxn, addCustomer, addEmployee, updateProfile } from "./actions";
import { DeleteBizTxn } from "./DeleteBizTxn";

export const dynamic = "force-dynamic";
export const metadata = { title: "Businesses" };

const KIND_LABEL: Record<string, string> = {
  revenue: "Revenue", direct_cost: "Direct cost", operating_expense: "Operating expense", employee_payment: "Employee payment / incentive",
  asset_purchase: "Asset purchase", loan_in: "Loan received", loan_repayment: "Loan repayment", owner_drawing: "Owner drawing (paid to me)",
  distribution: "Dividend / distribution (paid to me)", capital_in: "Capital introduced",
};
const STREAM_LABEL = (s: string) => s.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
const TABS = [["overview", "Overview"], ["records", "Sales & expenses"], ["people", "Employees & customers"], ["balance", "Assets & liabilities"], ["profile", "Profile"]] as const;

export default async function BusinessPage({ searchParams }: { searchParams: Promise<{ b?: string; tab?: string; month?: string }> }) {
  const sp = await searchParams;
  const { supabase } = await requireUser();
  const today = todayISO();
  const month = /^\d{4}-\d{2}$/.test(sp.month ?? "") ? sp.month! : today.slice(0, 7);
  const start = `${month}-01`;
  const end = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).toISOString().slice(0, 10);
  const tab = TABS.some(([k]) => k === sp.tab) ? sp.tab! : "overview";

  const { data: businesses } = await supabase.from("businesses").select("*").eq("is_active", true).order("name");
  const biz = (businesses ?? []).find((b) => b.id === sp.b) ?? businesses?.[0];
  if (!biz) return <Empty>No businesses yet.</Empty>;
  const joint = biz.ownership_type === "joint";

  const [txQ, allTxQ, empQ, custQ, balQ, tasksQ, projQ] = await Promise.all([
    supabase.from("biz_transactions").select("*").eq("business_id", biz.id).gte("txn_date", start).lte("txn_date", end).order("txn_date", { ascending: false }),
    supabase.from("biz_transactions").select("kind, amount, scope, txn_date").eq("business_id", biz.id).lte("txn_date", end),
    supabase.from("biz_employees").select("*").eq("business_id", biz.id).order("full_name"),
    supabase.from("biz_customers").select("*").eq("business_id", biz.id).order("name"),
    supabase.from("biz_balance_items").select("*").eq("business_id", biz.id).order("as_of", { ascending: false }),
    supabase.from("tasks").select("id, title, due_date, status").eq("business_id", biz.id).in("status", ["todo", "in_progress"]).order("due_date"),
    supabase.from("projects").select("id, name, status").eq("business_id", biz.id),
  ]);

  const tx = txQ.data ?? [];
  const company = tx.filter((t) => t.scope === "company");
  const sum = (rows: typeof tx, kinds: string[]) => rows.filter((t) => kinds.includes(t.kind)).reduce((s, t) => s + Number(t.amount), 0);
  const revenue = sum(company, ["revenue"]);
  const direct = sum(company, ["direct_cost"]);
  const opex = sum(company, ["operating_expense"]);
  const staff = sum(company, ["employee_payment"]);
  const gross = revenue - direct;
  const net = gross - opex - staff;
  const myShareOfProfit = joint ? (net * Number(biz.ownership_pct)) / 100 : net;
  const paidToMe = sum(tx, ["owner_drawing", "distribution"]);
  const inflow = sum(company, ["revenue", "loan_in", "capital_in"]);
  const outflow = sum(company, ["direct_cost", "operating_expense", "employee_payment", "asset_purchase", "loan_repayment", "owner_drawing", "distribution"]);
  const byStream = Object.entries(company.filter((t) => t.kind === "revenue").reduce<Record<string, number>>((m, t) => {
    const k = t.stream ?? "other"; m[k] = (m[k] ?? 0) + Number(t.amount); return m;
  }, {})).sort((a, b) => b[1] - a[1]);

  // Cash position: latest recorded cash items plus net flow since their date.
  const bal = balQ.data ?? [];
  const latestCashDate = bal.filter((b) => b.kind === "cash")[0]?.as_of ?? null;
  const cashBase = bal.filter((b) => b.kind === "cash" && b.as_of === latestCashDate).reduce((s, b) => s + Number(b.amount), 0);
  const flowSince = (allTxQ.data ?? []).filter((t) => t.scope === "company" && latestCashDate && t.txn_date > latestCashDate)
    .reduce((s, t) => s + (["revenue", "loan_in", "capital_in"].includes(t.kind) ? 1 : -1) * Number(t.amount), 0);
  const assets = bal.filter((b) => b.kind === "asset").reduce((s, b) => s + Number(b.amount), 0);
  const liabilities = bal.filter((b) => b.kind === "liability").reduce((s, b) => s + Number(b.amount), 0);
  const owed = (custQ.data ?? []).reduce((s, c) => s + Number(c.balance_owed ?? 0), 0);

  const href = (o: { b?: string; tab?: string; month?: string }) => `/business?b=${o.b ?? biz.id}&tab=${o.tab ?? tab}&month=${o.month ?? month}`;
  const prev = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 2, 1)).toISOString().slice(0, 7);
  const next = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 1)).toISOString().slice(0, 7);

  return (
    <div className="space-y-5">
      <PageHeader title="Businesses" subtitle="Each business is kept separate. Business money is never counted as personal income automatically.">
        <div className="flex items-center gap-2 text-sm">
          <Link href={href({ month: prev })} className="btn-ghost !px-2 !py-1">‹</Link>
          <span className="font-semibold">{fmtDate(start, "MMMM yyyy")}</span>
          <Link href={href({ month: next })} className="btn-ghost !px-2 !py-1">›</Link>
        </div>
      </PageHeader>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {(businesses ?? []).map((b) => (
          <Link key={b.id} href={href({ b: b.id })} className={clsx("rounded-xl border-2 p-3 text-sm transition", b.id === biz.id ? "bg-white shadow-sm dark:bg-navy-900" : "border-transparent bg-slate-100 dark:bg-navy-900/50")} style={b.id === biz.id ? { borderColor: b.color } : undefined}>
            <div className="font-semibold">{b.name}</div>
            <div className="text-xs text-slate-500">{b.ownership_type === "joint" ? `Joint · my share ${b.ownership_pct}%` : "Individually owned"}</div>
          </Link>
        ))}
      </div>

      <nav className="flex gap-1 overflow-x-auto border-b border-slate-200 dark:border-navy-800">
        {TABS.map(([k, l]) => <Link key={k} href={href({ tab: k })} className={clsx("whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium", k === tab ? "border-accent-500" : "border-transparent text-slate-500")}>{l}</Link>)}
      </nav>

      {tab === "overview" && (
        <div className="space-y-6">
          {joint && (
            <div className="rounded-xl border border-violet-200 bg-violet-50 p-3 text-sm text-violet-900 dark:border-violet-900 dark:bg-violet-950/40 dark:text-violet-200">
              Figures below are for the <b>whole company</b>. Your {biz.ownership_pct}% share of the result is calculated separately. Only distributions actually paid to you count as your money.
            </div>
          )}
          <div className="grid gap-6 lg:grid-cols-2">
            <section className="card">
              <div className="mb-3 flex items-center justify-between"><h2 className="card-title">Profit &amp; loss</h2><BasisTag basis="actual" /></div>
              <table className="w-full text-sm">
                <tbody>
                  <Row l="Revenue" v={revenue} bold />
                  {byStream.map(([s, v]) => <Row key={s} l={`  ${STREAM_LABEL(s)}`} v={v} muted />)}
                  <Row l="Direct costs" v={-direct} />
                  <Row l="Gross profit" v={gross} bold line />
                  <Row l="Operating expenses" v={-opex} />
                  <Row l="Employee payments & incentives" v={-staff} />
                  <Row l={joint ? "Company net profit / (loss)" : "Net profit / (loss)"} v={net} bold line tone />
                  {joint && <Row l={`My ${biz.ownership_pct}% share (calculated)`} v={myShareOfProfit} muted />}
                </tbody>
              </table>
            </section>
            <section className="card">
              <div className="mb-3 flex items-center justify-between"><h2 className="card-title">Cash flow &amp; position</h2><BasisTag basis="actual" /></div>
              <table className="w-full text-sm">
                <tbody>
                  <Row l="Cash in" v={inflow} />
                  <Row l="Cash out" v={-outflow} />
                  <Row l="Net cash flow" v={inflow - outflow} bold line tone />
                  <Row l={latestCashDate ? `Cash position (from ${fmtDate(latestCashDate, "d MMM")} count)` : "Cash position"} v={latestCashDate ? cashBase + flowSince : null} bold />
                  <Row l="Owed by customers" v={owed} muted />
                  <Row l="Assets" v={assets} muted />
                  <Row l="Liabilities" v={-liabilities} muted />
                  <Row l={joint ? "Distributions paid to me" : "Drawings paid to me"} v={paidToMe} muted />
                </tbody>
              </table>
              {!latestCashDate && <p className="mt-2 text-xs text-slate-500">Record a cash count under Assets &amp; liabilities to track the cash position.</p>}
              {paidToMe > 0 && <p className="mt-2 text-xs text-slate-500">To count money paid to you as personal income, also record it in Personal Finance as income from {biz.name}.</p>}
            </section>
          </div>
          <div className="grid gap-6 lg:grid-cols-2">
            <section className="card">
              <h2 className="card-title mb-3">Outstanding tasks</h2>
              {tasksQ.data?.length ? <ul className="space-y-1 text-sm">{tasksQ.data.map((t) => <li key={t.id} className="flex justify-between"><span>{t.title}</span><span className="text-xs text-slate-500">{fmtDate(t.due_date, "d MMM")}</span></li>)}</ul>
                : <Empty>No open tasks linked to this business.</Empty>}
            </section>
            <section className="card">
              <h2 className="card-title mb-3">Projects</h2>
              {projQ.data?.length ? <ul className="space-y-1 text-sm">{projQ.data.map((p) => <li key={p.id}>{p.name} <span className="text-xs text-slate-500">{p.status.replace("_", " ")}</span></li>)}</ul>
                : <Empty>No projects linked.</Empty>}
            </section>
          </div>
        </div>
      )}

      {tab === "records" && (
        <div className="grid gap-6 lg:grid-cols-3">
          <section className="card lg:order-2">
            <h2 className="card-title mb-3">Record sale or expense</h2>
            <form action={addBizTxn} className="space-y-2 text-sm">
              <input type="hidden" name="business_id" value={biz.id} />
              <input name="txn_date" type="date" required defaultValue={today} className="input" aria-label="Date" />
              <select name="kind" className="input" aria-label="Type" defaultValue="revenue">
                {Object.entries(KIND_LABEL).filter(([k]) => joint || k !== "distribution").map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
              <select name="stream" className="input" aria-label="Revenue stream / product" defaultValue="">
                <option value="">Stream / product…</option>
                {(biz.revenue_streams as string[]).map((s) => <option key={s} value={s}>{STREAM_LABEL(s)}</option>)}
              </select>
              <input name="amount" type="number" step="0.01" min="0.01" required placeholder="Amount (GHS)" className="input" />
              <input name="description" placeholder="Description" className="input" />
              <select name="payment_method" className="input" aria-label="Payment method" defaultValue="Mobile money">
                {["Mobile money", "Cash", "Bank transfer", "Card", "Credit (unpaid)"].map((m) => <option key={m}>{m}</option>)}
              </select>
              {(empQ.data ?? []).length > 0 && (
                <select name="employee_id" className="input" aria-label="Employee" defaultValue="">
                  <option value="">Employee (for payments)…</option>{empQ.data!.map((e) => <option key={e.id} value={e.id}>{e.full_name}</option>)}
                </select>
              )}
              {(custQ.data ?? []).length > 0 && (
                <select name="customer_id" className="input" aria-label="Customer" defaultValue="">
                  <option value="">Customer…</option>{custQ.data!.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              )}
              {joint && (
                <select name="scope" className="input" aria-label="Whose figure" defaultValue="company">
                  <option value="company">Company-wide figure</option>
                  <option value="owner_share">Paid to me personally</option>
                </select>
              )}
              <button className="btn-primary w-full">Save</button>
            </form>
          </section>
          <section className="card lg:col-span-2 lg:order-1">
            <h2 className="card-title mb-3">{biz.name} · {fmtDate(start, "MMMM yyyy")}</h2>
            {tx.length ? (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="text-left text-xs text-slate-500"><tr><th className="py-2">Date</th><th>Type</th><th>Stream</th><th>Description</th><th className="text-right">Amount</th><th /></tr></thead>
                  <tbody>
                    {tx.map((t) => (
                      <tr key={t.id} className="border-t border-slate-100 dark:border-navy-800">
                        <td className="whitespace-nowrap py-2">{fmtDate(t.txn_date, "d MMM")}</td>
                        <td>{KIND_LABEL[t.kind]}{t.scope === "owner_share" && <span className="ml-1 text-xs text-violet-600">to me</span>}</td>
                        <td className="text-slate-500">{t.stream ? STREAM_LABEL(t.stream) : "—"}</td>
                        <td className="text-slate-500">{t.description}</td>
                        <td className={clsx("text-right tabular-nums", t.kind === "revenue" && "text-emerald-600")}>{fmtGHS(Number(t.amount))}</td>
                        <td className="text-right"><DeleteBizTxn id={t.id} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <Empty>No records for this month. Record daily sales and expenses here.</Empty>}
          </section>
        </div>
      )}

      {tab === "people" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="card">
            <h2 className="card-title mb-3">Employees</h2>
            {empQ.data?.length ? (
              <ul className="mb-4 divide-y divide-slate-100 text-sm dark:divide-navy-800">
                {empQ.data.map((e) => <li key={e.id} className="py-2"><b>{e.full_name}</b> <span className="text-slate-500">{e.role}</span><div className="text-xs text-slate-500">{e.base_pay ? `${fmtGHS(Number(e.base_pay))} base` : ""}{e.incentive_scheme ? ` · ${e.incentive_scheme}` : ""}{e.phone ? ` · ${e.phone}` : ""}</div></li>)}
              </ul>
            ) : <div className="mb-4"><Empty>No employees recorded.</Empty></div>}
            <form action={addEmployee} className="grid gap-2 text-sm sm:grid-cols-2">
              <input type="hidden" name="business_id" value={biz.id} />
              <input name="full_name" required placeholder="Full name" className="input" />
              <input name="role" placeholder="Role" className="input" />
              <input name="phone" placeholder="Phone" className="input" />
              <input name="base_pay" type="number" step="0.01" placeholder="Base pay (GHS)" className="input" />
              <input name="incentive_scheme" placeholder="Incentive scheme" className="input sm:col-span-2" />
              <input name="start_date" type="date" className="input" aria-label="Start date" />
              <button className="btn-primary">Add employee</button>
            </form>
          </section>
          <section className="card">
            <h2 className="card-title mb-3">Customers</h2>
            {custQ.data?.length ? (
              <ul className="mb-4 divide-y divide-slate-100 text-sm dark:divide-navy-800">
                {custQ.data.map((c) => <li key={c.id} className="flex justify-between py-2"><span><b>{c.name}</b> <span className="text-xs text-slate-500">{[c.plan, c.location, c.phone].filter(Boolean).join(" · ")}</span></span>{Number(c.balance_owed) > 0 && <span className="text-xs text-amber-600">owes {fmtGHS(Number(c.balance_owed))}</span>}</li>)}
              </ul>
            ) : <div className="mb-4"><Empty>No customers recorded.</Empty></div>}
            <form action={addCustomer} className="grid gap-2 text-sm sm:grid-cols-2">
              <input type="hidden" name="business_id" value={biz.id} />
              <input name="name" required placeholder="Customer name" className="input" />
              <input name="phone" placeholder="Phone" className="input" />
              <input name="location" placeholder="Location" className="input" />
              <input name="plan" placeholder="Plan / service" className="input" />
              <input name="balance_owed" type="number" step="0.01" placeholder="Amount owed (GHS)" className="input" />
              <button className="btn-primary">Add customer</button>
            </form>
          </section>
        </div>
      )}

      {tab === "balance" && (
        <div className="grid gap-6 lg:grid-cols-3">
          <section className="card lg:col-span-2">
            <h2 className="card-title mb-3">Assets, liabilities &amp; cash counts</h2>
            {bal.length ? (
              <table className="w-full text-sm">
                <thead className="text-left text-xs text-slate-500"><tr><th className="py-2">Date</th><th>Type</th><th>Item</th><th className="text-right">Amount</th></tr></thead>
                <tbody>{bal.map((b) => <tr key={b.id} className="border-t border-slate-100 dark:border-navy-800"><td className="py-2">{fmtDate(b.as_of, "d MMM yyyy")}</td><td className="capitalize">{b.kind}</td><td>{b.name}</td><td className="text-right tabular-nums">{fmtGHS(Number(b.amount))}</td></tr>)}</tbody>
              </table>
            ) : <Empty>Record equipment, stock, loans owed and cash counts here.</Empty>}
          </section>
          <section className="card">
            <h2 className="card-title mb-3">Add item</h2>
            <form action={addBalanceItem} className="space-y-2 text-sm">
              <input type="hidden" name="business_id" value={biz.id} />
              <select name="kind" className="input" aria-label="Type"><option value="cash">Cash count / balance</option><option value="asset">Asset</option><option value="liability">Liability / debt</option></select>
              <input name="name" required placeholder="e.g. MoMo wallet, Router stock, Supplier credit" className="input" />
              <input name="amount" type="number" step="0.01" required placeholder="Amount (GHS)" className="input" />
              <input name="as_of" type="date" defaultValue={today} className="input" aria-label="As of" />
              <input name="notes" placeholder="Notes" className="input" />
              <button className="btn-primary w-full">Save</button>
            </form>
          </section>
        </div>
      )}

      {tab === "profile" && (
        <section className="card max-w-2xl">
          <h2 className="card-title mb-3">{biz.name}</h2>
          <p className="mb-4 text-sm text-slate-600 dark:text-slate-300">{biz.description}</p>
          <dl className="mb-4 grid grid-cols-2 gap-3 text-sm">
            <div><dt className="text-xs text-slate-500">Ownership</dt><dd>{joint ? `Jointly owned · my share ${biz.ownership_pct}%` : "Individually owned (100%)"}</dd></div>
            <div><dt className="text-xs text-slate-500">Revenue streams</dt><dd>{(biz.revenue_streams as string[]).map(STREAM_LABEL).join(", ")}</dd></div>
          </dl>
          <form action={updateProfile} className="space-y-2 text-sm">
            <input type="hidden" name="business_id" value={biz.id} />
            <label className="label" htmlFor="reg">Registration status</label>
            <input id="reg" name="registration_status" defaultValue={biz.registration_status ?? ""} placeholder="e.g. Unregistered; registration in progress" className="input" />
            <label className="label" htmlFor="obj">Business objectives for 2027</label>
            <textarea id="obj" name="objectives" rows={4} defaultValue={biz.objectives ?? ""} className="input" />
            <button className="btn-primary">Save profile</button>
          </form>
        </section>
      )}
    </div>
  );
}

function Row({ l, v, bold, muted, line, tone }: { l: string; v: number | null; bold?: boolean; muted?: boolean; line?: boolean; tone?: boolean }) {
  return (
    <tr className={clsx(line && "border-t border-slate-200 dark:border-navy-700")}>
      <td className={clsx("py-1.5 whitespace-pre", bold && "font-semibold", muted && "text-slate-500")}>{l}</td>
      <td className={clsx("text-right tabular-nums", bold && "font-semibold", muted && "text-slate-500", tone && v !== null && (v < 0 ? "text-red-600" : "text-emerald-600"))}>
        {v === null ? "—" : v < 0 ? `(${fmtGHS(-v)})` : fmtGHS(v)}
      </td>
    </tr>
  );
}
