"use client";
import { useTransition } from "react";
import { setStage } from "./actions";
import { STAGES } from "./stages";

export function StageSelect({ id, stage }: { id: string; stage: string }) {
  const [pending, start] = useTransition();
  return (
    <select aria-label="Pipeline stage" defaultValue={stage} disabled={pending} className="input !w-auto !py-1 text-xs"
      onChange={(e) => start(() => setStage(id, e.target.value))}>
      {STAGES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
    </select>
  );
}
