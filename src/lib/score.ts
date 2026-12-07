/**
 * Daily execution score (0–100).
 * Measures completion of what mattered today, not how many tasks were created:
 * - the day's three priorities count 3×, other critical/high tasks 2×, the rest 1×;
 * - only tasks due today (or carried over and still due) are counted;
 * - it is a ratio, so adding more tasks never raises the score by itself.
 */
export type ScoreTask = { id: string; status: string; priority: string };

export function executionScore(tasks: ScoreTask[], priorityIds: string[]) {
  if (!tasks.length) return null;
  let total = 0;
  let done = 0;
  for (const t of tasks) {
    if (t.status === "cancelled") continue;
    const w = priorityIds.includes(t.id) ? 3 : t.priority === "critical" || t.priority === "high" ? 2 : 1;
    total += w;
    if (t.status === "done") done += w;
  }
  return total ? Math.round((done / total) * 100) : null;
}
