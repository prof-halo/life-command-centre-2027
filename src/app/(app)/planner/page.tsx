import { ComingSoon } from "@/components/ui";
export const metadata = { title: "Daily Planner" };
export default function Page() {
  return <ComingSoon title="Daily Planner" phase={2} points={["Tasks with deadlines, priority, category, estimated and actual time, notes, files, subtasks and recurrence", "Link tasks to goals, milestones and projects; reschedule unfinished work", "Morning planning: schedule, three key priorities, deadlines, reminders", "Evening review: accomplished, unfinished and why, carry-overs, lesson of the day", "Daily execution score based on meaningful completion, not task count"]} />;
}
