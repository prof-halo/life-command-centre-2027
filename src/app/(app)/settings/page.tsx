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
        <h2 className="card-title mb-2">Integrations</h2>
        <IntegrationList items={integ ?? []} />
      </section>
    </div>
  );
}
