import { formatInTimeZone } from "date-fns-tz";

export const TZ = "Africa/Accra";

/** Today's date (yyyy-MM-dd) in Ghana time. */
export function todayISO(d = new Date()) {
  return formatInTimeZone(d, TZ, "yyyy-MM-dd");
}

export function fmtDate(value: string | Date | null | undefined, pattern = "d MMM yyyy") {
  if (!value) return "—";
  const d = typeof value === "string" && value.length === 10 ? new Date(value + "T00:00:00Z") : new Date(value);
  return formatInTimeZone(d, TZ, pattern);
}

export function fmtGHS(n: number | null | undefined) {
  if (n === null || n === undefined) return "—";
  return new Intl.NumberFormat("en-GH", { style: "currency", currency: "GHS", maximumFractionDigits: 2 }).format(n);
}

export function daysUntil(iso: string, from = todayISO()) {
  return Math.round((Date.parse(iso + "T00:00:00Z") - Date.parse(from + "T00:00:00Z")) / 86400000);
}

export const LIFE_AREAS = {
  academic_professional: { label: "Academic & Professional Growth", short: "Academic", color: "#2563eb" },
  financial: { label: "Financial Stability & Wealth Creation", short: "Finance", color: "#16a34a" },
  business: { label: "Business Consolidation & Growth", short: "Business", color: "#f97316" },
  family: { label: "Family & Personal Responsibilities", short: "Family", color: "#db2777" },
  health_development: { label: "Health, Personal Development & Discipline", short: "Health & Growth", color: "#0d9488" },
} as const;
export type LifeArea = keyof typeof LIFE_AREAS;

export const STATUS_LABEL: Record<string, string> = {
  not_started: "Not Started", in_progress: "In Progress", on_track: "On Track", at_risk: "At Risk",
  overdue: "Overdue", completed: "Completed", deferred: "Deferred", cancelled: "Cancelled",
};

export const STATUS_STYLE: Record<string, string> = {
  not_started: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  in_progress: "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300",
  on_track: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
  at_risk: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
  overdue: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300",
  completed: "bg-emerald-600 text-white",
  deferred: "bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400",
  cancelled: "bg-slate-200 text-slate-500 line-through dark:bg-slate-800",
};

const MOTIVATION = [
  "Execution beats planning. Do the next meaningful thing.",
  "Consolidate what you have before you chase what you want.",
  "Small, consistent actions build an extraordinary year.",
  "Focus is saying no to good things so the great ones get done.",
  "Protect your priorities before others fill your day.",
  "Progress, not perfection. Move one milestone today.",
  "Discipline is choosing what you want most over what you want now.",
];
export function motivationFor(iso: string) {
  const day = Math.floor(Date.parse(iso + "T00:00:00Z") / 86400000);
  return MOTIVATION[day % MOTIVATION.length];
}
