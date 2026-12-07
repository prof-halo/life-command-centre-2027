import Link from "next/link";
import clsx from "clsx";
import { Lock } from "lucide-react";
import { requireUser } from "@/lib/supabase/server";
import { fmtDate, fmtGHS, todayISO } from "@/lib/format";
import { Empty, PageHeader } from "@/components/ui";
import { addLegal, addMember, addRecord, addWelfare } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Family & Responsibilities" };

const CATS = [["accommodation", "Accommodation"], ["household_support", "Household support"], ["school", "School-related"], ["medical", "Medical & healthcare"],
  ["clothing_essentials", "Clothing & essentials"], ["parenting", "Parenting commitment"], ["co_parenting", "Co-parenting arrangement"],
  ["appointment", "Appointment"], ["important_date", "Important date"], ["legal_administrative", "Legal / administrative"], ["other", "Other"]] as const;
const WELFARE = [["financial_provision", "Monthly financial provision"], ["healthcare", "Healthcare appointment"], ["education", "Education need"],
  ["developmental_milestone", "Developmental milestone"], ["parenting_activity", "Parenting activity"], ["important_date", "Important date"], ["note", "Note / follow-up"]] as const;
const TABS = [["overview", "Overview"], ["records", "Records"], ["children", "Children's welfare"], ["legal", "Legal & administrative"]] as const;

export default async function FamilyPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const sp = await searchParams;
  const tab = TABS.some(([k]) => k === sp.tab) ? sp.tab! : "overview";
  const { supabase, user } = await requireUser();
  const { data: me } = await supabase.from("profiles").select("role").eq("id", user!.id).single();
  if (me?.role !== "owner") return <Empty>This module is private to the owner.</Empty>;

  const today = todayISO();
  const yearStart = `${today.slice(0, 4)}-01-01`;
  const [members, records, welfare, legal, support, ms] = await Promise.all([
    supabase.from("family_members").select("*").order("name"),
    supabase.from("family_records").select("*").order("record_date", { ascending: false }),
    supabase.from("child_welfare_entries").select("*").order("entry_date", { ascending: false }),
    supabase.from("legal_matters").select("*").order("milestone_date"),
    supabase.from("fin_transactions").select("amount, txn_date").eq("is_family_support", true).gte("txn_date", yearStart),
    supabase.from("milestones").select("id, title, due_date, status, goals!inner(code)").eq("goals.code", "G7").order("due_date"),
  ]);
  const name = (id: string | null) => members.data?.find((m) => m.id === id)?.name;
  const supportYear = (support.data ?? []).reduce((s, t) => s + Number(t.amount), 0);
  const supportMonth = (support.data ?? []).filter((t) => t.txn_date.startsWith(today.slice(0, 7))).reduce((s, t) => s + Number(t.amount), 0);
  const followUps = (records.data ?? []).filter((r) => r.follow_up_date && r.follow_up_date >= today).sort((a, b) => a.follow_up_date!.localeCompare(b.follow_up_date!));

  return (
    <div className="space-y-5">
      <PageHeader title="Family & Responsibilities" subtitle="Private to you. Never shared with any other user." >
        <span className="badge bg-pink-100 text-pink-800 dark:bg-pink-950 dark:text-pink-200"><Lock className="mr-1 h-3 w-3" />Private</span>
      </PageHeader>
      <nav className="flex gap-1 overflow-x-auto border-b border-slate-200 dark:border-navy-800">
        {TABS.map(([k, l]) => <Link key={k} href={`/family?tab=${k}`} className={clsx("whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium", k === tab ? "border-accent-500" : "border-transparent text-slate-500")}>{l}</Link>)}
      </nav>

      {tab === "overview" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="card">
            <h2 className="card-title mb-3">Commitments &amp; milestones</h2>
            <ul className="space-y-2 text-sm">
              {(ms.data ?? []).map((m) => <li key={m.id} className="flex justify-between gap-3"><span className={m.status === "done" ? "text-slate-400 line-through" : ""}>{m.title}</span><span className="whitespace-nowrap text-xs text-slate-500">{fmtDate(m.due_date)}</span></li>)}
            </ul>
            <p className="mt-3 text-xs text-slate-500">All dates are editable targets, subject to discussion, circumstances and professional advice.</p>
          </section>
          <section className="card">
            <h2 className="card-title mb-3">Family financial support</h2>
            <dl className="grid grid-cols-2 gap-3 text-sm">
              <div><dt className="text-xs text-slate-500">This month</dt><dd className="text-lg font-semibold tabular-nums">{fmtGHS(supportMonth)}</dd></div>
              <div><dt className="text-xs text-slate-500">This year</dt><dd className="text-lg font-semibold tabular-nums">{fmtGHS(supportYear)}</dd></div>
            </dl>
            <p className="mt-3 text-xs text-slate-500">Tick &ldquo;Family support&rdquo; when recording a payment in Personal Finance to include it here.</p>
          </section>
          <section className="card">
            <h2 className="card-title mb-3">Upcoming follow-ups</h2>
            {followUps.length ? <ul className="space-y-1 text-sm">{followUps.slice(0, 8).map((r) => <li key={r.id} className="flex justify-between gap-3"><span>{r.follow_up ?? r.title}</span><span className="text-xs text-slate-500">{fmtDate(r.follow_up_date)}</span></li>)}</ul> : <Empty>No follow-ups scheduled.</Empty>}
          </section>
          <section className="card">
            <h2 className="card-title mb-3">Family members</h2>
            {members.data?.length ? <ul className="mb-3 space-y-1 text-sm">{members.data.map((m) => <li key={m.id}><b>{m.name}</b> <span className="text-slate-500">{[m.relationship, m.school, m.date_of_birth && `born ${fmtDate(m.date_of_birth)}`].filter(Boolean).join(" · ")}</span></li>)}</ul> : <div className="mb-3"><Empty>Add the people you want to track. Nothing is assumed.</Empty></div>}
            <form action={addMember} className="grid gap-2 text-sm sm:grid-cols-2">
              <input name="name" required placeholder="Name" className="input" />
              <input name="relationship" placeholder="Relationship" className="input" />
              <input name="school" placeholder="School (if any)" className="input" />
              <input name="date_of_birth" type="date" className="input" aria-label="Date of birth" />
              <button className="btn-primary sm:col-span-2">Add person</button>
            </form>
          </section>
        </div>
      )}

      {tab === "records" && (
        <div className="grid gap-6 lg:grid-cols-3">
          <section className="card lg:order-2">
            <h2 className="card-title mb-3">Add record</h2>
            <form action={addRecord} className="space-y-2 text-sm">
              <select name="category" className="input" aria-label="Category">{CATS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
              <input name="title" required placeholder="Title" className="input" />
              <input name="record_date" type="date" defaultValue={today} className="input" aria-label="Date" />
              <select name="member_id" className="input" aria-label="Person" defaultValue=""><option value="">Person (optional)…</option>{members.data?.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select>
              <input name="amount" type="number" step="0.01" placeholder="Amount (GHS, optional)" className="input" />
              <input name="status" placeholder="Status" className="input" />
              <textarea name="notes" rows={2} placeholder="Notes" className="input" />
              <input name="follow_up" placeholder="Follow-up action" className="input" />
              <input name="follow_up_date" type="date" className="input" aria-label="Follow-up date" />
              <button className="btn-primary w-full">Save</button>
            </form>
          </section>
          <section className="card lg:col-span-2 lg:order-1">
            <h2 className="card-title mb-3">Records</h2>
            {records.data?.length ? (
              <ul className="divide-y divide-slate-100 text-sm dark:divide-navy-800">
                {records.data.map((r) => (
                  <li key={r.id} className="py-2">
                    <div className="flex justify-between gap-3"><span><span className="badge mr-2 bg-pink-50 text-pink-800 dark:bg-pink-950 dark:text-pink-200">{CATS.find(([k]) => k === r.category)?.[1]}</span>{r.title}</span><span className="whitespace-nowrap text-xs text-slate-500">{fmtDate(r.record_date)}</span></div>
                    <div className="text-xs text-slate-500">{[name(r.member_id), r.amount && fmtGHS(Number(r.amount)), r.status, r.notes].filter(Boolean).join(" · ")}</div>
                  </li>
                ))}
              </ul>
            ) : <Empty>Accommodation, household support, school, medical and other records will appear here.</Empty>}
          </section>
        </div>
      )}

      {tab === "children" && (
        <div className="grid gap-6 lg:grid-cols-3">
          <section className="card lg:order-2">
            <h2 className="card-title mb-3">Add entry</h2>
            <form action={addWelfare} className="space-y-2 text-sm">
              <select name="member_id" className="input" aria-label="Child" defaultValue=""><option value="">Child…</option>{members.data?.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select>
              <select name="entry_type" className="input" aria-label="Type">{WELFARE.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
              <input name="title" required placeholder="Title" className="input" />
              <input name="entry_date" type="date" required defaultValue={today} className="input" aria-label="Date" />
              <input name="amount" type="number" step="0.01" placeholder="Amount (GHS, optional)" className="input" />
              <textarea name="notes" rows={2} placeholder="Notes" className="input" />
              <input name="follow_up" placeholder="Follow-up action" className="input" />
              <button className="btn-primary w-full">Save</button>
            </form>
          </section>
          <section className="card lg:col-span-2 lg:order-1">
            <h2 className="card-title mb-3">Children&apos;s welfare tracker</h2>
            {welfare.data?.length ? (
              <ul className="divide-y divide-slate-100 text-sm dark:divide-navy-800">
                {welfare.data.map((w) => (
                  <li key={w.id} className="py-2">
                    <div className="flex justify-between gap-3"><span><span className="badge mr-2 bg-slate-100 text-slate-700 dark:bg-navy-800 dark:text-slate-200">{WELFARE.find(([k]) => k === w.entry_type)?.[1]}</span>{w.title}</span><span className="whitespace-nowrap text-xs text-slate-500">{fmtDate(w.entry_date)}</span></div>
                    <div className="text-xs text-slate-500">{[name(w.member_id), w.amount && fmtGHS(Number(w.amount)), w.notes, w.follow_up && `Follow-up: ${w.follow_up}`].filter(Boolean).join(" · ")}</div>
                  </li>
                ))}
              </ul>
            ) : <Empty>Record financial provision, healthcare, education needs, milestones, activities and important dates.</Empty>}
          </section>
        </div>
      )}

      {tab === "legal" && (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-300 bg-slate-50 p-3 text-sm text-slate-700 dark:border-navy-700 dark:bg-navy-900 dark:text-slate-300">
            This section only stores what you enter, including advice from your legal adviser. The app does not give legal advice, make legal decisions, or assume that any obligation starts or ends at a particular point.
          </div>
          <div className="grid gap-6 lg:grid-cols-3">
            <section className="card lg:col-span-2">
              <h2 className="card-title mb-3">Legal &amp; administrative matters</h2>
              {legal.data?.length ? (
                <ul className="divide-y divide-slate-100 text-sm dark:divide-navy-800">
                  {legal.data.map((l) => (
                    <li key={l.id} className="space-y-1 py-3">
                      <div className="flex justify-between gap-3"><b>{l.title}</b><span className="text-xs text-slate-500">{l.status} · {fmtDate(l.milestone_date)}</span></div>
                      {l.advisor && <div className="text-xs text-slate-500">Adviser: {l.advisor}</div>}
                      {l.advice_received && <div><span className="text-xs font-semibold text-slate-500">Advice received: </span>{l.advice_received}</div>}
                      {l.outstanding_matters && <div><span className="text-xs font-semibold text-slate-500">Outstanding: </span>{l.outstanding_matters}</div>}
                      {l.notes && <div className="text-slate-500">{l.notes}</div>}
                    </li>
                  ))}
                </ul>
              ) : <Empty>No matters recorded yet.</Empty>}
            </section>
            <section className="card">
              <h2 className="card-title mb-3">Add matter</h2>
              <form action={addLegal} className="space-y-2 text-sm">
                <input name="title" required placeholder="e.g. Initial legal consultation" className="input" />
                <input name="advisor" placeholder="Legal adviser" className="input" />
                <input name="milestone_date" type="date" className="input" aria-label="Milestone date" />
                <textarea name="advice_received" rows={3} placeholder="Advice received (as given by your adviser)" className="input" />
                <textarea name="outstanding_matters" rows={2} placeholder="Outstanding matters" className="input" />
                <select name="status" className="input" aria-label="Status"><option value="open">Open</option><option value="in_progress">In progress</option><option value="awaiting_advice">Awaiting advice</option><option value="closed">Closed</option></select>
                <textarea name="notes" rows={2} placeholder="Notes" className="input" />
                <button className="btn-primary w-full">Save</button>
              </form>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
