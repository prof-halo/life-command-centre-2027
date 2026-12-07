"use client";
import { useRef, useTransition } from "react";
import { createEvent } from "./actions";

export function EventForm({ defaultDate }: { defaultDate: string }) {
  const [pending, start] = useTransition();
  const ref = useRef<HTMLFormElement>(null);
  return (
    <form ref={ref} action={(fd) => start(async () => { await createEvent(fd); ref.current?.reset(); })} className="space-y-2 text-sm">
      <input name="title" required placeholder="Title" className="input" />
      <input name="date" type="date" required defaultValue={defaultDate} className="input" aria-label="Date" />
      <div className="flex gap-2">
        <input name="time" type="time" className="input" aria-label="Start time (leave empty for all day)" />
        <input name="end_time" type="time" className="input" aria-label="End time" />
      </div>
      <select name="category" className="input" aria-label="Category" defaultValue="personal">
        <option value="academic">Academic</option><option value="business">Business</option><option value="family">Family (private)</option>
        <option value="finance">Finance / payment date</option><option value="health">Health</option><option value="personal">Personal development</option>
      </select>
      <select name="recurrence" className="input" aria-label="Repeat" defaultValue="">
        <option value="">One-time</option><option value="FREQ=DAILY">Daily</option><option value="FREQ=WEEKLY">Weekly</option>
        <option value="FREQ=MONTHLY">Monthly</option><option value="FREQ=YEARLY">Yearly</option>
      </select>
      <textarea name="description" rows={2} placeholder="Notes" className="input" />
      <button className="btn-primary w-full" disabled={pending}>{pending ? "Saving…" : "Add event"}</button>
      <p className="text-xs text-slate-500">Leave the time empty for an all-day event. An identical event at the same time is not added twice.</p>
    </form>
  );
}
