"use client";
import { useTransition } from "react";
import { toggleProjectMilestone } from "./actions";

export function MsCheck({ id, done, label }: { id: string; done: boolean; label: string }) {
  const [pending, start] = useTransition();
  return <input type="checkbox" checked={done} disabled={pending} aria-label={`Complete ${label}`} className="h-4 w-4 accent-orange-500"
    onChange={(e) => start(() => toggleProjectMilestone(id, e.target.checked))} />;
}
