import { Check, X } from "lucide-react";
import { PASSWORD_RULES } from "@/lib/password";

export function PasswordChecklist({ value }: { value: string }) {
  return (
    <ul className="mt-2 grid grid-cols-2 gap-1 text-xs">
      {PASSWORD_RULES.map((r) => {
        const ok = r.test(value);
        return (
          <li key={r.label} className={ok ? "text-emerald-600" : "text-slate-500"}>
            {ok ? <Check className="mr-1 inline h-3 w-3" /> : <X className="mr-1 inline h-3 w-3" />}
            {r.label}
          </li>
        );
      })}
    </ul>
  );
}
