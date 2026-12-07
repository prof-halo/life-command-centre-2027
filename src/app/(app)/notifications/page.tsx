import { requireUser } from "@/lib/supabase/server";
import { fmtDate } from "@/lib/format";
import { Empty, PageHeader } from "@/components/ui";
import { IntegrationList } from "@/components/IntegrationList";
import { PushSetup } from "@/components/PushSetup";
import { saveDeadlineSettings, saveSchedule } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Notifications" };

const WHEN: Record<string, string> = {
  daily_briefing: "Every day, 6:00 a.m.",
  evening_review: "Every day, 8:30 p.m.",
  business_review: "Mondays, 8:00 p.m.",
  finance_review: "Fridays, 7:00 p.m.",
  weekly_planning: "Sundays, 6:00 p.m.",
  monthly_review: "Last day of each month, 6:00 p.m.",
  quarterly_review: "End of each quarter, 5:00 p.m.",
};

export default async function NotificationsPage() {
  const { supabase } = await requireUser();
  const [{ data: schedules }, { data: integ }, { data: log }, { data: alerts }] = await Promise.all([
    supabase.from("notification_schedules").select("*").order("schedule"),
    supabase.from("integration_status").select("integration, configured, detail"),
    supabase.from("notification_log").select("*").neq("channel", "claim").order("scheduled_for", { ascending: false }).limit(50),
    supabase.from("deadline_alert_settings").select("*").maybeSingle(),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader title="Notifications" subtitle="All times are Ghana time (Africa/Accra)" />
      <section className="card">
        <h2 className="card-title mb-2">Delivery channels</h2>
        <IntegrationList items={integ ?? []} />
      </section>
      <section className="card">
        <h2 className="card-title mb-3">Push on this device</h2>
        <PushSetup />
      </section>
      <section className="card">
        <h2 className="card-title mb-3">Scheduled reminders</h2>
        <ul className="divide-y divide-slate-100 dark:divide-navy-800">
          {(schedules ?? []).map((s) => (
            <li key={s.id} className="py-3">
              <form action={saveSchedule} className="flex flex-wrap items-center justify-between gap-2">
                <input type="hidden" name="id" value={s.id} />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium">{s.name}</div>
                  <div className="text-xs text-slate-500">{WHEN[s.key] ?? s.schedule} · {s.description}</div>
                </div>
                <div className="flex items-center gap-3 text-xs">
                  <label className="flex items-center gap-1"><input type="checkbox" name="enabled" defaultChecked={s.enabled} className="accent-orange-500" />On</label>
                  <label className="flex items-center gap-1"><input type="checkbox" name="push" defaultChecked={s.channels.includes("push")} className="accent-orange-500" />Push</label>
                  <label className="flex items-center gap-1"><input type="checkbox" name="email" defaultChecked={s.channels.includes("email")} className="accent-orange-500" />Email</label>
                  <button className="btn-ghost !px-2 !py-1">Save</button>
                </div>
              </form>
            </li>
          ))}
        </ul>
        <form action={saveDeadlineSettings} className="mt-4 flex flex-wrap items-center gap-3 rounded-xl bg-slate-50 p-3 text-xs dark:bg-navy-950">
          <span className="font-semibold">Deadline alerts (7:00 a.m.):</span>
          {[7, 3, 1, 0].map((d) => <label key={d} className="flex items-center gap-1"><input type="checkbox" name={`d${d}`} defaultChecked={alerts?.days_before?.includes(d) ?? true} className="accent-orange-500" />{d === 0 ? "On the day" : `${d} day${d > 1 ? "s" : ""} before`}</label>)}
          <label className="flex items-center gap-1"><input type="checkbox" name="overdue" defaultChecked={alerts?.overdue_daily ?? true} className="accent-orange-500" />Daily while overdue</label>
          <label className="flex items-center gap-1"><input type="checkbox" name="push" defaultChecked={alerts?.channels?.includes("push") ?? true} className="accent-orange-500" />Push</label>
          <label className="flex items-center gap-1"><input type="checkbox" name="email" defaultChecked={alerts?.channels?.includes("email") ?? false} className="accent-orange-500" />Email</label>
          <button className="btn-ghost !px-2 !py-1">Save</button>
          <span className="w-full text-slate-500">Alerts are combined into one message a day to avoid repetition. Private items are shown without their titles.</span>
        </form>
      </section>
      <section className="card">
        <h2 className="card-title mb-3">Notification log</h2>
        {log?.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-slate-500"><tr><th className="py-2">Type</th><th>Channel</th><th>Recipient</th><th>Scheduled</th><th>Status</th><th>Failure reason</th></tr></thead>
              <tbody>
                {log.map((l) => (
                  <tr key={l.id} className="border-t border-slate-100 dark:border-navy-800">
                    <td className="py-2">{l.type}</td><td>{l.channel}</td><td>{l.recipient}</td>
                    <td>{fmtDate(l.scheduled_for, "d MMM, HH:mm")}</td><td>{l.status}</td><td className="text-red-600">{l.failure_reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <Empty>Nothing sent yet.</Empty>}
      </section>
    </div>
  );
}
