import { requireUser } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui";
import { IntegrationList } from "@/components/IntegrationList";

export const dynamic = "force-dynamic";
export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const { supabase, user } = await requireUser();
  const [{ data: profile }, { data: integ }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user!.id).single(),
    supabase.from("integration_status").select("integration, configured, detail"),
  ]);
  return (
    <div className="space-y-6">
      <PageHeader title="Settings" />
      <section className="card">
        <h2 className="card-title mb-3">Account</h2>
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <div><dt className="text-xs text-slate-500">Name</dt><dd>{profile?.full_name || "—"}</dd></div>
          <div><dt className="text-xs text-slate-500">Email</dt><dd>{user?.email}</dd></div>
          <div><dt className="text-xs text-slate-500">Role</dt><dd className="capitalize">{profile?.role?.replace("_", " ")}</dd></div>
          <div><dt className="text-xs text-slate-500">Time zone · currency</dt><dd>{profile?.timezone} · {profile?.currency}</dd></div>
        </dl>
        <p className="mt-4 text-xs text-slate-500">You are signed out automatically after 30 minutes of inactivity. Use &ldquo;Forgot password&rdquo; on the sign-in screen to change your password.</p>
      </section>
      <section className="card">
        <h2 className="card-title mb-3">Access &amp; users</h2>
        <p className="text-sm text-slate-600 dark:text-slate-300">Public registration is disabled. Future users (Personal Assistant, Financial Assistant, Business Manager, Read-only viewer) can only join by your invitation and will see only the modules you grant. The Family module can never be shared.</p>
      </section>
      <section className="card">
        <h2 className="card-title mb-2">Backup &amp; recovery</h2>
        <p className="mb-3 text-sm text-slate-600 dark:text-slate-300">Download a complete copy of your data. Keep the JSON file somewhere safe (for example Google Drive). It is the full machine-readable backup used for recovery. The Excel workbook has one sheet per table for reading and analysis.</p>
        <div className="flex flex-wrap gap-2">
          <a href="/settings/backup?format=json" className="btn-primary">Download full backup (JSON)</a>
          <a href="/settings/backup?format=xlsx" className="btn-ghost border border-slate-200 dark:border-navy-700">Download as Excel</a>
        </div>
        <p className="mt-3 text-xs text-slate-500">Your data is also stored in Supabase&apos;s managed Postgres database in the cloud. Each download is recorded in the audit log.</p>
      </section>
      <section className="card">
        <h2 className="card-title mb-2">Integrations</h2>
        <IntegrationList items={integ ?? []} />
      </section>
    </div>
  );
}
