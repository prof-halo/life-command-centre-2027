import { NextResponse } from "next/server";
import { requireUser } from "@/lib/supabase/server";
import { buildReport, PERIODS, type Period } from "@/lib/reports";
import { toCsv, toXlsx, type Sheet } from "@/lib/export";
import { todayISO } from "@/lib/format";

export async function GET(request: Request) {
  const { supabase, user } = await requireUser();
  if (!user) return new NextResponse("Unauthorised", { status: 401 });
  const u = new URL(request.url);
  const p = (PERIODS.some(([k]) => k === u.searchParams.get("p")) ? u.searchParams.get("p") : "week") as Period;
  const d = /^\d{4}-\d{2}-\d{2}$/.test(u.searchParams.get("d") ?? "") ? u.searchParams.get("d")! : todayISO();
  const format = u.searchParams.get("format") === "csv" ? "csv" : "xlsx";
  const r = await buildReport(supabase, p, d);

  const sheets: Sheet[] = [
    { name: "Summary", rows: [
      { Measure: "Period", Value: `${r.from} to ${r.to}` },
      { Measure: "Tasks completed", Value: r.execution.completed.length },
      { Measure: "Tasks outstanding", Value: r.execution.outstanding.length },
      { Measure: "Average execution score (%)", Value: r.execution.avgScore },
      { Measure: "Evening reviews completed", Value: r.execution.reviewsDone },
      { Measure: "Income (GHS)", Value: r.finance.income },
      { Measure: "Expenditure (GHS)", Value: r.finance.expense },
      { Measure: "Debt service (GHS)", Value: r.finance.debt },
      { Measure: "Savings (GHS)", Value: r.finance.savings },
      { Measure: "Investments (GHS)", Value: r.finance.investment },
      { Measure: "Surplus (GHS)", Value: r.surplus },
      { Measure: "Exercise sessions", Value: r.health.exercise },
    ] },
    { name: "Goals", rows: r.goals.map((g) => ({ Code: g.code, Goal: g.title, "Progress %": Number(g.progress), Status: g.computed_status, Target: g.target_date })) },
    { name: "Tasks completed", rows: r.execution.completed.map((t) => ({ Task: t.title, Priority: t.priority, Completed: t.completed_at, "Est. min": t.estimated_minutes, "Actual min": t.actual_minutes })) },
    { name: "Tasks outstanding", rows: r.execution.outstanding.map((t) => ({ Task: t.title, Priority: t.priority, Due: t.due_date })) },
    { name: "Daily scores", rows: r.execution.scores.map((s) => ({ Date: s.plan_date, "Execution score": s.execution_score, "Evening review": s.evening_done_at ? "Yes" : "No", Lesson: s.lesson })) },
    { name: "Spending", rows: r.spendByCat.map(([c, v]) => ({ Category: c, "Amount (GHS)": v })) },
    { name: "Businesses", rows: r.businesses.map((b) => ({ Business: b.name, "Revenue (GHS)": b.revenue, "Costs (GHS)": b.costs, "Result (GHS)": b.result, "Ownership %": b.share })) },
    { name: "Habits", rows: r.health.habits.map((h) => ({ Habit: h.name, Done: h.done, Target: h.target })) },
  ];
  const name = `life-command-centre-${p}-report-${r.from}`;
  if (format === "csv") {
    return new NextResponse(toCsv(sheets), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${name}.csv"`, "Cache-Control": "no-store" } });
  }
  const buf = await toXlsx(sheets);
  return new NextResponse(new Uint8Array(buf), { headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": `attachment; filename="${name}.xlsx"`, "Cache-Control": "no-store" } });
}
