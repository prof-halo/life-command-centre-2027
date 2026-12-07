import Link from "next/link";
import { requireUser } from "@/lib/supabase/server";
import { LIFE_AREAS, type LifeArea, fmtDate } from "@/lib/format";
import { PageHeader, ProgressBar, StatusBadge } from "@/components/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "My Goals" };

export default async function GoalsPage() {
  const { supabase } = await requireUser();
  const { data: goals } = await supabase.from("goal_progress")
    .select("id, code, title, description, life_area, priority, progress, computed_status, target_date, milestone_count, milestones_done, next_milestone_date, level")
    .eq("level", "annual").order("sort_order");

  return (
    <div>
      <PageHeader title="My Goals" subtitle="Annual goals → quarterly objectives → monthly targets → weekly tasks → daily actions" />
      <div className="space-y-8">
        {(Object.keys(LIFE_AREAS) as LifeArea[]).map((area) => {
          const gs = (goals ?? []).filter((g) => g.life_area === area);
          if (!gs.length) return null;
          return (
            <section key={area}>
              <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-slate-500">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: LIFE_AREAS[area].color }} />
                {LIFE_AREAS[area].label}
              </h2>
              <div className="grid gap-4 md:grid-cols-2">
                {gs.map((g) => (
                  <Link key={g.id} href={`/goals/${g.id}`} className="card block transition hover:shadow-md">
                    <div className="mb-2 flex items-start justify-between gap-3">
                      <h3 className="font-semibold"><span className="mr-1.5 text-slate-400">{g.code}</span>{g.title}</h3>
                      <StatusBadge status={g.computed_status} />
                    </div>
                    <p className="mb-3 line-clamp-2 text-sm text-slate-500 dark:text-slate-400">{g.description}</p>
                    <ProgressBar value={Number(g.progress)} color={LIFE_AREAS[area].color} />
                    <div className="mt-2 flex flex-wrap justify-between gap-2 text-xs text-slate-500">
                      <span>{Number(g.progress).toFixed(0)}% · {g.milestones_done}/{g.milestone_count} milestones</span>
                      <span>Next: {fmtDate(g.next_milestone_date, "d MMM")} · Due {fmtDate(g.target_date, "d MMM yyyy")}</span>
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
