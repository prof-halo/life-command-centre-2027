"use client";
import { useEffect, useState } from "react";
import { Bell, BellOff, Send } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

function urlBase64ToUint8Array(base64: string) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

export function PushSetup() {
  const [state, setState] = useState<"loading" | "unsupported" | "denied" | "off" | "on">("loading");
  const [msg, setMsg] = useState<string | null>(null);
  const supabase = createClient();

  useEffect(() => {
    (async () => {
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return setState("unsupported");
      if (Notification.permission === "denied") return setState("denied");
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = await reg?.pushManager.getSubscription();
      setState(sub ? "on" : "off");
    })();
  }, []);

  async function enable() {
    setMsg(null);
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") { setState(perm === "denied" ? "denied" : "off"); return; }
      const reg = (await navigator.serviceWorker.getRegistration()) ?? (await navigator.serviceWorker.register("/sw.js"));
      await navigator.serviceWorker.ready;
      const { data: key, error } = await supabase.rpc("get_vapid_public_key");
      if (error || !key) throw new Error("Push service is not ready yet. Try again in a few minutes.");
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(key as string) });
      const json = sub.toJSON();
      const { error: e2 } = await supabase.from("push_subscriptions").upsert({
        endpoint: json.endpoint, p256dh: json.keys!.p256dh, auth: json.keys!.auth, user_agent: navigator.userAgent.slice(0, 120),
      }, { onConflict: "endpoint" });
      if (e2) throw e2;
      setState("on");
      setMsg("Push notifications are on for this device.");
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Could not enable notifications.");
    }
  }

  async function disable() {
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = await reg?.pushManager.getSubscription();
    if (sub) {
      await supabase.from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
      await sub.unsubscribe();
    }
    setState("off");
    setMsg("Push notifications are off for this device.");
  }

  async function test(preview?: "briefing") {
    setMsg("Sending…");
    const { error } = await supabase.functions.invoke("notify", { body: preview ? { preview, channels: ["push", "email"] } : { channels: ["push"] } });
    setMsg(error ? `Failed: ${error.message}` : "Sent. Check this device, and the notification log below.");
  }

  return (
    <div className="space-y-3 text-sm">
      <p className="text-slate-600 dark:text-slate-300">
        Push notifications are sent by the server at the scheduled times, so they arrive even when the app is closed. Turn them on separately on each phone or computer you use. On Android, install the app (browser menu → <i>Install app</i> / <i>Add to Home screen</i>) for the most reliable delivery.
      </p>
      {state === "unsupported" && <p className="text-amber-700">This browser does not support push notifications.</p>}
      {state === "denied" && <p className="text-amber-700">Notifications are blocked for this site. Allow them in your browser&apos;s site settings, then reload.</p>}
      <div className="flex flex-wrap gap-2">
        {state === "off" && <button onClick={enable} className="btn-primary"><Bell className="h-4 w-4" />Enable on this device</button>}
        {state === "on" && <button onClick={disable} className="btn-ghost border border-slate-200 dark:border-navy-700"><BellOff className="h-4 w-4" />Turn off on this device</button>}
        {state === "on" && <button onClick={() => test()} className="btn-ghost border border-slate-200 dark:border-navy-700"><Send className="h-4 w-4" />Send test</button>}
        <button onClick={() => test("briefing")} className="btn-ghost border border-slate-200 dark:border-navy-700">Preview today&apos;s briefing</button>
      </div>
      {msg && <p className="text-slate-600 dark:text-slate-300">{msg}</p>}
    </div>
  );
}
