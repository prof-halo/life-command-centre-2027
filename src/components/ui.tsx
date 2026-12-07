import clsx from "clsx";
import { STATUS_LABEL, STATUS_STYLE } from "@/lib/format";

export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: string; children?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold text-navy-900 sm:text-3xl dark:text-white">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{subtitle}</p>}
      </div>
      {children}
    </div>
  );
}

export function ProgressBar({ value, color }: { value: number; color?: string }) {
  const v = Math.max(0, Math.min(100, value));
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-navy-800" role="progressbar" aria-valuenow={v} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full rounded-full transition-all" style={{ width: `${v}%`, background: color ?? "var(--color-accent-500)" }} />
    </div>
  );
}

export function StatusBadge({ status }: { status: string }) {
  return <span className={clsx("badge", STATUS_STYLE[status])}>{STATUS_LABEL[status] ?? status}</span>;
}

export function BasisTag({ basis }: { basis: "actual" | "planned" | "estimated" | "historical_reference" }) {
  const map = {
    actual: ["Actual", "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"],
    planned: ["Planned", "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300"],
    estimated: ["Estimated", "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"],
    historical_reference: ["Historical reference", "bg-slate-200 text-slate-700 dark:bg-navy-800 dark:text-slate-300"],
  } as const;
  const [label, cls] = map[basis];
  return <span className={clsx("badge", cls)}>{label}</span>;
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-xl border border-dashed border-slate-300 p-4 text-sm text-slate-500 dark:border-navy-700 dark:text-slate-400">{children}</p>;
}

export function ComingSoon({ title, phase, points }: { title: string; phase: number; points: string[] }) {
  return (
    <div>
      <PageHeader title={title} subtitle={`Arrives in Phase ${phase}`} />
      <div className="card">
        <p className="mb-3 text-sm text-slate-600 dark:text-slate-300">The data structures for this module are already in place. The screens will include:</p>
        <ul className="list-disc space-y-1 pl-5 text-sm text-slate-600 dark:text-slate-300">
          {points.map((p) => <li key={p}>{p}</li>)}
        </ul>
      </div>
    </div>
  );
}
