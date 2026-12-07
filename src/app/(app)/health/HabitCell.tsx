"use client";
import { useTransition, useState } from "react";
import clsx from "clsx";
import { logHabit } from "./actions";

export function HabitCell({ habitId, date, kind, value, isToday }: { habitId: string; date: string; kind: string; value: number | null; isToday: boolean }) {
  const [pending, start] = useTransition();
  const [v, setV] = useState(value);
  if (kind === "boolean") {
    return (
      <button disabled={pending} aria-label={`${v ? "Unmark" : "Mark"} ${date}`} aria-pressed={!!v}
        onClick={() => { const nv = v ? null : 1; setV(nv); start(() => logHabit(habitId, date, nv)); }}
        className={clsx("h-8 w-8 rounded-lg border text-sm", v ? "border-emerald-500 bg-emerald-500 text-white" : "border-slate-200 dark:border-navy-700", isToday && "ring-2 ring-accent-400")}>
        {v ? "✓" : ""}
      </button>
    );
  }
  return (
    <input type="number" step="any" min={0} defaultValue={v ?? ""} aria-label={`Value for ${date}`} disabled={pending}
      onBlur={(e) => { const nv = e.target.value === "" ? null : Number(e.target.value); if (nv !== v) { setV(nv); start(() => logHabit(habitId, date, nv)); } }}
      className={clsx("h-8 w-12 rounded-lg border bg-transparent text-center text-xs", v ? "border-emerald-500" : "border-slate-200 dark:border-navy-700", isToday && "ring-2 ring-accent-400")} />
  );
}
