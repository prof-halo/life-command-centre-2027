import { requireUser } from "@/lib/supabase/server";
import { fmtDate, todayISO } from "@/lib/format";
import { PageHeader } from "@/components/ui";
import { PlannerClient, type Task } from "./PlannerClient";

export const dynamic = "force-dynamic";
export const metadata = { title: "Daily Planner" };

export default async function PlannerPage() {
  const { supabase } = await requireUser();
  const today = todayISO();
  const week = new Date(Date.parse(today) + 7 * 86400000).toISOString().slice(0, 10);
  const [tasksQ, upcomingQ, planQ, goalsQ, projectsQ, eventsQ, msQ] = await Promise.all([
    supabase.from("tasks").select("*")
      .or(`and(due_date.lte.${today},status.in.(todo,in_progress)),and(status.eq.done,completed_at.gte.${today}T00:00:00Z)`)
      .order("due_date").order("priority"),
    supabase.from("tasks").select("*").gt("due_date", today).lte("due_date", week).in("status", ["todo", "in_progress"]).order("due_date"),
    supabase.from("daily_plans").select("*").eq("plan_date", today).maybeSingle(),
    supabase.from("goals").select("id, code, title").eq("level", "annual").order("sort_order"),
    supabase.from("projects").select("id, name").order("name"),
    supabase.from("calendar_events").select("id, title, starts_at, all_day").gte("starts_at", `${today}T00:00:00Z`).lt("starts_at", `${today}T23:59:59Z`).order("starts_at"),
    supabase.from("milestones").select("id, title, due_date").neq("status", "done").gte("due_date", today).lte("due_date", week).order("due_date"),
  ]);

  return (
    <div>
      <PageHeader title="Daily Planner" subtitle={fmtDate(new Date(), "EEEE, d MMMM yyyy")} />
      <PlannerClient
        today={today}
        tasks={(tasksQ.data ?? []) as Task[]}
        upcoming={(upcomingQ.data ?? []) as Task[]}
        plan={planQ.data}
        goals={goalsQ.data ?? []}
        projects={projectsQ.data ?? []}
        events={eventsQ.data ?? []}
        deadlines={msQ.data ?? []}
      />
    </div>
  );
}
