"use client";
import { useTransition } from "react";
import { Trash2 } from "lucide-react";
import { deleteTransaction } from "./actions";

export function DeleteTxn({ id }: { id: string }) {
  const [pending, start] = useTransition();
  return (
    <button disabled={pending} aria-label="Delete transaction" className="p-1 text-slate-300 hover:text-red-500"
      onClick={() => start(() => deleteTransaction(id))}>
      <Trash2 className="h-4 w-4" />
    </button>
  );
}
