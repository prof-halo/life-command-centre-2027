"use client";
import { useTransition } from "react";
import { Trash2 } from "lucide-react";
import { deleteBizTxn } from "./actions";

export function DeleteBizTxn({ id }: { id: string }) {
  const [pending, start] = useTransition();
  return (
    <button disabled={pending} aria-label="Delete record" className="p-1 text-slate-300 hover:text-red-500" onClick={() => start(() => deleteBizTxn(id))}>
      <Trash2 className="h-4 w-4" />
    </button>
  );
}
