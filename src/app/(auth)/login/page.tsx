"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { isStrong } from "@/lib/password";
import { PasswordChecklist } from "@/components/PasswordChecklist";

type Mode = "signin" | "setup" | "forgot";

export default function LoginPage() {
  const router = useRouter();
  const supabase = createClient();
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "error" | "info"; text: string } | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        router.replace("/");
        router.refresh();
      } else if (mode === "setup") {
        if (!isStrong(password)) throw new Error("Please choose a stronger password.");
        const { data, error } = await supabase.auth.signUp({
          email, password,
          options: { data: { full_name: name }, emailRedirectTo: `${location.origin}/auth/callback` },
        });
        if (error) throw new Error(/invitation|Database error/i.test(error.message)
          ? "This email has not been invited. Access is by invitation only." : error.message);
        if (data.session) { router.replace("/"); router.refresh(); }
        else setMsg({ kind: "info", text: "Check your inbox to confirm your email, then sign in." });
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${location.origin}/auth/callback?next=/reset-password`,
        });
        if (error) throw error;
        setMsg({ kind: "info", text: "If that email has an account, a reset link is on its way." });
      }
    } catch (err) {
      setMsg({ kind: "error", text: err instanceof Error ? err.message : "Something went wrong." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <h2 className="text-lg font-semibold">
        {mode === "signin" ? "Sign in" : mode === "setup" ? "Set up your invited account" : "Reset your password"}
      </h2>
      {mode === "setup" && (
        <div>
          <label className="label" htmlFor="name">Full name</label>
          <input id="name" className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
        </div>
      )}
      <div>
        <label className="label" htmlFor="email">Email</label>
        <input id="email" type="email" required className="input" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
      </div>
      {mode !== "forgot" && (
        <div>
          <label className="label" htmlFor="password">Password</label>
          <input id="password" type="password" required className="input" value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={mode === "setup" ? "new-password" : "current-password"} />
          {mode === "setup" && <PasswordChecklist value={password} />}
        </div>
      )}
      {msg && (
        <p role="alert" className={`rounded-lg p-3 text-sm ${msg.kind === "error" ? "bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300" : "bg-blue-50 text-blue-800 dark:bg-blue-950 dark:text-blue-200"}`}>
          {msg.text}
        </p>
      )}
      <button className="btn-primary w-full" disabled={busy}>
        {busy ? "Please wait…" : mode === "signin" ? "Sign in" : mode === "setup" ? "Create account" : "Send reset link"}
      </button>
      <div className="flex justify-between text-sm">
        {mode !== "signin" ? (
          <button type="button" className="text-navy-600 hover:underline dark:text-accent-400" onClick={() => setMode("signin")}>Back to sign in</button>
        ) : (
          <button type="button" className="text-navy-600 hover:underline dark:text-accent-400" onClick={() => setMode("forgot")}>Forgot password?</button>
        )}
        {mode === "signin" && (
          <button type="button" className="text-slate-500 hover:underline" onClick={() => setMode("setup")}>I have an invitation</button>
        )}
      </div>
    </form>
  );
}
