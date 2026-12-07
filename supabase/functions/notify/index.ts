// 2027 Life Command Centre notifier.
// Called every 5 minutes by pg_cron (x-cron-secret header) and on demand by the
// signed-in owner for a test notification (Authorization: Bearer <user JWT>).
// Africa/Accra is UTC+0 with no daylight saving, so UTC wall time == Ghana time.
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const APP_URL = Deno.env.get("APP_URL") ?? "https://lifecommandce.netlify.app";
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

const secret = async (name: string) => {
  const { data } = await db.rpc("get_app_secret", { secret_name: name });
  return (data as string | null) ?? null;
};

// ---------- cron matching ----------
function fieldMatch(field: string, value: number, lastDom?: number): boolean {
  return field.split(",").some((part) => {
    if (part === "*") return true;
    if (part === "$" || part === "L") return lastDom !== undefined && value === lastDom;
    const step = part.match(/^\*\/(\d+)$/);
    if (step) return value % Number(step[1]) === 0;
    const range = part.match(/^(\d+)-(\d+)$/);
    if (range) return value >= Number(range[1]) && value <= Number(range[2]);
    return Number(part) === value;
  });
}
function cronMatches(expr: string, d: Date) {
  const [mi, h, dom, mon, dow] = expr.trim().split(/\s+/);
  const lastDom = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  return fieldMatch(mi, d.getUTCMinutes()) && fieldMatch(h, d.getUTCHours()) && fieldMatch(dom, d.getUTCDate(), lastDom)
    && fieldMatch(mon, d.getUTCMonth() + 1) && fieldMatch(dow, d.getUTCDay());
}
/** The minute (if any) in the last 5-minute window at which `expr` fired. */
function firedAt(expr: string, now: Date): Date | null {
  for (let i = 0; i < 5; i++) {
    const t = new Date(now.getTime() - i * 60000);
    t.setUTCSeconds(0, 0);
    if (cronMatches(expr, t)) return t;
  }
  return null;
}

const iso = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (s: string, n: number) => iso(new Date(Date.parse(s + "T00:00:00Z") + n * 86400000));
const ghs = (n: number) => `GHS ${n.toLocaleString("en-GH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
const MOTIVATION = [
  "Execution beats planning. Do the next meaningful thing.",
  "Consolidate what you have before you chase what you want.",
  "Small, consistent actions build an extraordinary year.",
  "Focus is saying no to good things so the great ones get done.",
  "Protect your priorities before others fill your day.",
  "Progress, not perfection. Move one milestone today.",
  "Discipline is choosing what you want most over what you want now.",
];

type Msg = { title: string; body: string; url: string; html?: string; tag: string };

// ---------- message builders ----------
async function dailyBriefing(owner: string, today: string): Promise<Msg> {
  const week = addDays(today, 7);
  const q = (t: string) => db.from(t).select("*").eq("owner_id", owner);
  const [plan, open, events, ms, habits, debts, bizTasks, famFollow] = await Promise.all([
    q("daily_plans").eq("plan_date", today).maybeSingle(),
    q("tasks").in("status", ["todo", "in_progress"]).lte("due_date", week).order("due_date"),
    q("calendar_events").gte("starts_at", `${today}T00:00:00Z`).lte("starts_at", `${today}T23:59:59Z`).order("starts_at"),
    q("milestones").neq("status", "done").gte("due_date", today).lte("due_date", week).order("due_date"),
    q("habits").eq("is_active", true),
    q("fin_debts").eq("is_active", true),
    q("tasks").not("business_id", "is", null).in("status", ["todo", "in_progress"]).lte("due_date", addDays(today, 3)),
    q("family_records").gte("follow_up_date", today).lte("follow_up_date", addDays(today, 3)),
  ]);
  const tasks = (open.data ?? []) as { id: string; title: string; due_date: string; priority: string }[];
  const prioIds: string[] = plan.data?.priority_task_ids ?? [];
  const rank: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3 };
  const priorities = prioIds.length
    ? tasks.filter((t) => prioIds.includes(t.id))
    : tasks.filter((t) => t.due_date <= today).sort((a, b) => rank[a.priority] - rank[b.priority]).slice(0, 3);
  const overdue = tasks.filter((t) => t.due_date < today);
  const dom = Number(today.slice(8));
  const debtDue = (debts.data ?? []).filter((d) => d.payment_day && d.payment_day >= dom && d.payment_day <= dom + 3);
  const dow = new Date(today + "T00:00:00Z").getUTCDay();
  const finance: string[] = debtDue.map((d) => `${d.lender} repayment${d.monthly_payment ? ` (${ghs(Number(d.monthly_payment))})` : ""} due on the ${d.payment_day}th`);
  if (dow === 5) finance.push("Weekly personal finance review tonight at 7:00 p.m.");
  if (today >= "2027-01-01" && today <= "2027-01-15") finance.push("Financial opening-balance review due by 15 January.");
  const famCount = (famFollow.data ?? []).length;
  const motivation = MOTIVATION[Math.floor(Date.parse(today) / 86400000) % MOTIVATION.length];
  const dateLine = new Date(today + "T00:00:00Z").toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

  const sections: [string, string[]][] = [
    ["Three priorities", priorities.map((t) => t.title)],
    ["Appointments today", (events.data ?? []).map((e) => `${e.all_day ? "All day" : e.starts_at.slice(11, 16)} · ${e.title}`)],
    ["Deadlines this week", (ms.data ?? []).map((m) => `${m.due_date} · ${m.title}`)],
    ["Overdue tasks", overdue.map((t) => `${t.title} (due ${t.due_date})`)],
    ["Habits", (habits.data ?? []).map((h) => h.name)],
    ["Financial reminders", finance],
    ["Business follow-ups", (bizTasks.data ?? []).map((t) => t.title)],
    ["Family responsibilities", famCount ? [`${famCount} private follow-up${famCount > 1 ? "s" : ""} in the next 3 days (open the app to view)`] : []],
  ];
  const html = `<div style="font-family:system-ui,Segoe UI,sans-serif;max-width:560px;margin:auto;color:#0f172a">
    <div style="background:#14244f;color:#fff;padding:20px;border-radius:14px 14px 0 0">
      <div style="font-size:12px;letter-spacing:.2em;color:#fb923c">FOCUS. BUILD. CONSOLIDATE. GROW.</div>
      <h1 style="margin:6px 0 0;font-size:20px">Daily briefing · ${esc(dateLine)}</h1></div>
    <div style="border:1px solid #e2e8f0;border-top:0;padding:20px;border-radius:0 0 14px 14px">
    ${sections.map(([h, items]) => `<h3 style="margin:16px 0 6px;font-size:13px;text-transform:uppercase;color:#64748b">${h}</h3>${items.length ? `<ul style="margin:0;padding-left:18px">${items.map((i) => `<li>${esc(i)}</li>`).join("")}</ul>` : `<p style="margin:0;color:#94a3b8">None</p>`}`).join("")}
    <p style="margin-top:20px;font-style:italic;color:#334155">“${esc(motivation)}”</p>
    <p><a href="${APP_URL}/planner" style="background:#f97316;color:#070e24;padding:10px 16px;border-radius:10px;text-decoration:none;font-weight:600">Plan my day</a></p></div></div>`;
  const body = [
    priorities.length ? `Top: ${priorities.map((p) => p.title).join("; ")}` : "Choose your three priorities.",
    overdue.length ? `${overdue.length} overdue.` : "",
    (ms.data ?? []).length ? `${(ms.data ?? []).length} deadline(s) this week.` : "",
  ].filter(Boolean).join(" ");
  return { title: `Good morning · ${dateLine}`, body, url: "/planner", html, tag: "daily-briefing" };
}

const SIMPLE: Record<string, Msg> = {
  evening_review: { title: "Evening review", body: "What did you accomplish today? Take five minutes to review and plan tomorrow.", url: "/planner", tag: "evening" },
  business_review: { title: "Weekly business review", body: "Review sales, expenses and open tasks for LeoPrints, LeoNet, PATH Group and WiFi Router 2.", url: "/business", tag: "business-review" },
  finance_review: { title: "Weekly personal finance review", body: "Record this week's income and spending, check savings allocations and debt repayments.", url: "/finance", tag: "finance-review" },
  weekly_planning: { title: "Weekly planning", body: "Choose your three most important priorities for the week ahead.", url: "/planner", tag: "weekly-planning" },
  monthly_review: { title: "Monthly performance review", body: "Review goal progress, finances and business results for the month.", url: "/reports", tag: "monthly-review" },
  quarterly_review: { title: "Quarterly strategic review", body: "Step back: which goals are on track, at risk or need a new plan?", url: "/reports", tag: "quarterly-review" },
};

// ---------- delivery ----------
async function ensureVapid() {
  let pub = await secret("vapid_public_key");
  let priv = await secret("vapid_private_key");
  if (!pub || !priv) {
    const k = webpush.generateVAPIDKeys();
    await db.rpc("set_app_secret", { secret_name: "vapid_private_key", secret_value: k.privateKey });
    await db.rpc("set_app_secret", { secret_name: "vapid_public_key", secret_value: k.publicKey });
    pub = k.publicKey; priv = k.privateKey;
  }
  webpush.setVapidDetails("mailto:no-reply@life-command-centre.app", pub, priv);
}

async function log(owner: string, type: string, channel: string, recipient: string | null, scheduled: Date, status: string, reason: string | null, dedupe: string | null, payload: unknown) {
  const { error } = await db.from("notification_log").insert({
    owner_id: owner, type, channel, recipient, scheduled_for: scheduled.toISOString(),
    sent_at: status === "sent" ? new Date().toISOString() : null, status, failure_reason: reason, dedupe_key: dedupe, payload,
  });
  return !error; // a duplicate dedupe_key means it was already handled
}

async function claim(owner: string, type: string, scheduled: Date, dedupe: string) {
  // Insert a marker first so overlapping runs never double-send.
  const { error } = await db.from("notification_log").insert({ owner_id: owner, type, channel: "claim", scheduled_for: scheduled.toISOString(), status: "skipped", dedupe_key: dedupe });
  return !error;
}

async function sendPush(owner: string, m: Msg, type: string, at: Date) {
  const { data: subs } = await db.from("push_subscriptions").select("*").eq("user_id", owner);
  if (!subs?.length) { await log(owner, type, "push", null, at, "skipped", "No device has enabled push notifications yet", null, null); return; }
  for (const s of subs) {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        JSON.stringify({ title: m.title, body: m.body, url: m.url, tag: m.tag }), { TTL: 3600 });
      await log(owner, type, "push", s.user_agent ?? "device", at, "sent", null, null, { title: m.title });
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) await db.from("push_subscriptions").delete().eq("id", s.id);
      await log(owner, type, "push", s.user_agent ?? "device", at, "failed", `${code ?? ""} ${(e as Error).message}`.trim(), null, null);
    }
  }
}

async function sendEmail(owner: string, email: string | null, m: Msg, type: string, at: Date) {
  const key = (await secret("resend_api_key")) ?? Deno.env.get("RESEND_API_KEY") ?? null;
  if (!key) { await log(owner, type, "email", email, at, "skipped", "Email provider not connected (add a Resend API key)", null, null); return; }
  if (!email) { await log(owner, type, "email", null, at, "failed", "No email address on the account", null, null); return; }
  const from = (await secret("email_from")) ?? "Life Command Centre <onboarding@resend.dev>";
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to: [email], subject: m.title, html: m.html ?? `<p>${esc(m.body)}</p><p><a href="${APP_URL}${m.url}">Open the app</a></p>` }),
  });
  await log(owner, type, "email", email, at, res.ok ? "sent" : "failed", res.ok ? null : `${res.status} ${(await res.text()).slice(0, 200)}`, null, null);
}

async function deliver(owner: string, channels: string[], m: Msg, type: string, at: Date) {
  const { data: u } = await db.auth.admin.getUserById(owner);
  if (channels.includes("push")) await sendPush(owner, m, type, at);
  if (channels.includes("email")) await sendEmail(owner, u.user?.email ?? null, m, type, at);
}

// ---------- deadline alerts (once a day at 07:00) ----------
async function deadlineAlerts(owner: string, today: string, at: Date) {
  const { data: cfg } = await db.from("deadline_alert_settings").select("*").eq("owner_id", owner).maybeSingle();
  const days: number[] = cfg?.days_before ?? [7, 3, 1, 0];
  const channels: string[] = cfg?.channels ?? ["push"];
  const [ms, tasks] = await Promise.all([
    db.from("milestones").select("id, title, due_date, is_private").eq("owner_id", owner).neq("status", "done").not("due_date", "is", null).lte("due_date", addDays(today, Math.max(...days))),
    db.from("tasks").select("id, title, due_date, priority, is_private").eq("owner_id", owner).in("status", ["todo", "in_progress"]).in("priority", ["critical", "high"]).not("due_date", "is", null).lte("due_date", addDays(today, Math.max(...days))),
  ]);
  const items = [...(ms.data ?? []).map((x) => ({ ...x, kind: "Milestone" })), ...(tasks.data ?? []).map((x) => ({ ...x, kind: "Task" }))];
  const lines: string[] = [];
  for (const it of items) {
    const d = Math.round((Date.parse(it.due_date + "T00:00:00Z") - Date.parse(today + "T00:00:00Z")) / 86400000);
    const label = it.is_private ? `A private ${it.kind.toLowerCase()}` : `${it.kind}: ${it.title}`;
    if (d < 0 && cfg?.overdue_daily !== false) lines.push(`${label} is overdue (${-d} day${d === -1 ? "" : "s"})`);
    else if (days.includes(d)) lines.push(d === 0 ? `${label} is due today` : `${label} is due in ${d} day${d === 1 ? "" : "s"}`);
  }
  if (!lines.length) return;
  if (!(await claim(owner, "deadline_alerts", at, `${owner}:deadlines:${today}`))) return;
  const m: Msg = { title: `${lines.length} deadline alert${lines.length > 1 ? "s" : ""}`, body: lines.slice(0, 4).join(" · "), url: "/", tag: "deadlines",
    html: `<h2>Deadline alerts</h2><ul>${lines.map((l) => `<li>${esc(l)}</li>`).join("")}</ul><p><a href="${APP_URL}/">Open the app</a></p>` };
  await deliver(owner, channels, m, "deadline_alerts", at);
}

// ---------- main ----------
async function run(now: Date) {
  await ensureVapid();
  const { data: owners } = await db.from("profiles").select("id").eq("role", "owner");
  const today = iso(now);
  let fired = 0;
  for (const { id: owner } of owners ?? []) {
    const { data: schedules } = await db.from("notification_schedules").select("*").eq("owner_id", owner).eq("enabled", true);
    for (const s of schedules ?? []) {
      const at = firedAt(s.schedule, now);
      if (!at) continue;
      if (!(await claim(owner, s.key, at, `${owner}:${s.key}:${at.toISOString().slice(0, 16)}`))) continue;
      const m = s.key === "daily_briefing" ? await dailyBriefing(owner, today) : SIMPLE[s.key] ?? { title: s.name, body: s.description ?? "", url: "/", tag: s.key };
      await deliver(owner, s.channels, m, s.key, at);
      fired++;
    }
    const seven = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 7, 0));
    if (now >= seven && now.getTime() - seven.getTime() < 5 * 60000) await deadlineAlerts(owner, today, seven);
  }
  await db.from("integration_status").update({ configured: true, detail: `Running every 5 minutes. Last run ${now.toISOString().slice(0, 16).replace("T", " ")} (Ghana time).`, updated_at: new Date().toISOString() }).eq("integration", "scheduler");
  await db.from("integration_status").update({ configured: true, detail: "Ready. Enable push on each device under Notifications.", updated_at: new Date().toISOString() }).eq("integration", "web_push");
  const hasEmail = !!((await secret("resend_api_key")) ?? Deno.env.get("RESEND_API_KEY"));
  await db.from("integration_status").update({ configured: hasEmail, detail: hasEmail ? "Connected (Resend)." : "Not connected: add a Resend API key to enable email.", updated_at: new Date().toISOString() }).eq("integration", "email_provider");
  return fired;
}

Deno.serve(async (req) => {
  const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info" };
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  try {
    const cronHeader = req.headers.get("x-cron-secret");
    if (cronHeader) {
      if (cronHeader !== (await secret("cron_secret"))) return new Response("Forbidden", { status: 403 });
      const fired = await run(new Date());
      return Response.json({ ok: true, fired });
    }
    // Owner-initiated test notification.
    const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
    if (!token) return new Response("Unauthorised", { status: 401, headers: cors });
    const { data: { user } } = await db.auth.getUser(token);
    if (!user) return new Response("Unauthorised", { status: 401, headers: cors });
    const { data: prof } = await db.from("profiles").select("role").eq("id", user.id).single();
    if (prof?.role !== "owner") return new Response("Forbidden", { status: 403, headers: cors });
    await ensureVapid();
    const body = await req.json().catch(() => ({}));
    const now = new Date();
    if (body.preview === "briefing") {
      const m = await dailyBriefing(user.id, iso(now));
      await deliver(user.id, body.channels ?? ["push", "email"], { ...m, title: `[Preview] ${m.title}` }, "daily_briefing_preview", now);
    } else {
      await deliver(user.id, body.channels ?? ["push"], { title: "Test notification", body: "Notifications are working on this device.", url: "/notifications", tag: "test" }, "test", now);
    }
    return Response.json({ ok: true }, { headers: cors });
  } catch (e) {
    console.error(e);
    return Response.json({ ok: false, error: (e as Error).message }, { status: 500, headers: cors });
  }
});
