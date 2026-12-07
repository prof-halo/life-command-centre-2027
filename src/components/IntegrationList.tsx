import { CheckCircle2, CircleAlert } from "lucide-react";

const LABELS: Record<string, string> = {
  email_provider: "Email notifications",
  web_push: "Android / browser push",
  scheduler: "Backend scheduler (6 a.m. briefing, reminders)",
  google_calendar: "Google Calendar",
};

export function IntegrationList({ items }: { items: { integration: string; configured: boolean; detail: string | null }[] }) {
  return (
    <ul className="divide-y divide-slate-100 dark:divide-navy-800">
      {items.map((i) => (
        <li key={i.integration} className="flex items-start gap-3 py-3">
          {i.configured ? <CheckCircle2 className="mt-0.5 h-5 w-5 text-emerald-600" /> : <CircleAlert className="mt-0.5 h-5 w-5 text-amber-500" />}
          <div>
            <div className="text-sm font-medium">{LABELS[i.integration] ?? i.integration} <span className={`ml-1 text-xs ${i.configured ? "text-emerald-600" : "text-amber-600"}`}>{i.configured ? "Operational" : "Not yet operational"}</span></div>
            {i.detail && <div className="text-xs text-slate-500">{i.detail}</div>}
          </div>
        </li>
      ))}
    </ul>
  );
}
