"use client";
import { useTransition } from "react";
import { toggleMilestone } from "../actions";

export function MilestoneCheck({ id, goalId, done, label }: { id: string; goalId: string; done: boolean; label: string }) {
  const [pending, start] = useTransition();
  return (
    <input type="checkbox" aria-label={`Mark "${label}" ${done ? "not done" : "done"}`} checked={done} disabled={pending}
      onChange={(e) => start(() => toggleMilestone(id, goalId, e.target.checked))}
      className="h-5 w-5 rounded accent-orange-500" />
  );
}
