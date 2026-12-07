export type CalEvent = { id: string; title: string; starts_at: string; ends_at: string | null; all_day: boolean; category: string; recurrence: string | null; milestone_id: string | null; description?: string | null };
export type Occurrence = CalEvent & { date: string };

const addDays = (iso: string, n: number) => new Date(Date.parse(iso + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);

/** Expands one-time and simple recurring (daily/weekly/monthly/yearly) events into [from, to]. */
export function expand(events: CalEvent[], from: string, to: string): Occurrence[] {
  const out: Occurrence[] = [];
  for (const e of events) {
    const first = e.starts_at.slice(0, 10);
    if (!e.recurrence) {
      if (first >= from && first <= to) out.push({ ...e, date: first });
      continue;
    }
    const rule = e.recurrence;
    let d = first;
    let guard = 0;
    while (d <= to && guard++ < 1000) {
      if (d >= from) out.push({ ...e, date: d });
      if (rule.includes("DAILY")) d = addDays(d, 1);
      else if (rule.includes("WEEKLY")) d = addDays(d, 7);
      else if (rule.includes("MONTHLY")) { const x = new Date(d + "T00:00:00Z"); x.setUTCMonth(x.getUTCMonth() + 1); d = x.toISOString().slice(0, 10); }
      else if (rule.includes("YEARLY")) { const x = new Date(d + "T00:00:00Z"); x.setUTCFullYear(x.getUTCFullYear() + 1); d = x.toISOString().slice(0, 10); }
      else break;
    }
  }
  return out.sort((a, b) => (a.date + a.starts_at.slice(11)).localeCompare(b.date + b.starts_at.slice(11)));
}

export const CATEGORY_COLOR: Record<string, string> = {
  academic: "#2563eb", business: "#f97316", family: "#db2777", finance: "#16a34a", health: "#0d9488", personal: "#64748b",
};
