import { NextResponse } from "next/server";
import { requireUser } from "@/lib/supabase/server";
import { toXlsx } from "@/lib/export";
import { todayISO } from "@/lib/format";

// Every table that holds the owner's data. RLS limits each query to what this user may see.
const TABLES = [
  "goals", "goal_progress_log", "goal_reviews", "milestones", "projects", "tasks", "daily_plans", "calendar_events",
  "fin_accounts", "fin_balance_snapshots", "fin_categories", "fin_transactions", "fin_debts", "fin_savings_goals", "fin_reference_figures", "fin_assets",
  "businesses", "biz_transactions", "biz_employees", "biz_customers", "biz_balance_items",
  "family_members", "family_records", "child_welfare_entries", "legal_matters",
  "habits", "habit_logs", "health_logs", "learning_items", "research_outputs", "career_records",
  "notification_schedules", "deadline_alert_settings", "attachments",
];

export async function GET(request: Request) {
  const { supabase, user } = await requireUser();
  if (!user) return new NextResponse("Unauthorised", { status: 401 });
  const { data: me } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  if (me?.role !== "owner") return new NextResponse("Only the owner can download a full backup", { status: 403 });
  const format = new URL(request.url).searchParams.get("format") === "xlsx" ? "xlsx" : "json";
  const data: Record<string, unknown[]> = {};
  for (const t of TABLES) {
    const all: unknown[] = [];
    for (let page = 0; ; page++) {
      const { data: rows, error } = await supabase.from(t).select("*").range(page * 1000, page * 1000 + 999);
      if (error) throw new Error(`${t}: ${error.message}`);
      all.push(...(rows ?? []));
      if (!rows || rows.length < 1000) break;
    }
    data[t] = all;
  }
  await supabase.from("audit_log").insert({ owner_id: user.id, actor_id: user.id, entity: "backup", action: `download_${format}`, detail: { tables: TABLES.length } });
  const name = `life-command-centre-backup-${todayISO()}`;
  if (format === "xlsx") {
    const buf = await toXlsx(TABLES.map((t) => ({ name: t, rows: data[t] as Record<string, unknown>[] })));
    return new NextResponse(new Uint8Array(buf), { headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": `attachment; filename="${name}.xlsx"`, "Cache-Control": "no-store" } });
  }
  const body = JSON.stringify({ app: "2027 Life Command Centre", exported_at: new Date().toISOString(), schema_version: 7, data }, null, 1);
  return new NextResponse(body, { headers: { "Content-Type": "application/json", "Content-Disposition": `attachment; filename="${name}.json"`, "Cache-Control": "no-store" } });
}
