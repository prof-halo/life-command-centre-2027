export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-gradient-to-br from-navy-900 via-navy-800 to-navy-950 p-4">
      <div className="w-full max-w-md">
        <div className="mb-6 text-center text-white">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl border-2 border-accent-500 text-lg font-bold">27</div>
          <h1 className="text-2xl font-bold">2027 Life Command Centre</h1>
          <p className="mt-1 text-sm tracking-[0.2em] text-accent-400">FOCUS. BUILD. CONSOLIDATE. GROW.</p>
        </div>
        <div className="rounded-2xl bg-white p-6 shadow-xl dark:bg-navy-900">{children}</div>
        <p className="mt-4 text-center text-xs text-navy-200">Private system · access by invitation only</p>
      </div>
    </main>
  );
}
