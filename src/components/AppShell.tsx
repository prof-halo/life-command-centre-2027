"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Menu, X, LogOut } from "lucide-react";
import clsx from "clsx";
import { NAV, MOBILE_PRIMARY } from "@/lib/nav";
import { ThemeToggle } from "./ThemeToggle";
import { createClient } from "@/lib/supabase/client";

const IDLE_MINUTES = 30;

function isActive(path: string, href: string) {
  return href === "/" ? path === "/" : path.startsWith(href);
}

export function AppShell({ children, userName }: { children: React.ReactNode; userName: string }) {
  const path = usePathname();
  const router = useRouter();
  const [drawer, setDrawer] = useState(false);

  useEffect(() => setDrawer(false), [path]);

  // Session expiry on inactivity.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const reset = () => {
      clearTimeout(timer);
      timer = setTimeout(async () => {
        await createClient().auth.signOut();
        router.replace("/login");
      }, IDLE_MINUTES * 60_000);
    };
    const events = ["mousemove", "keydown", "touchstart", "visibilitychange"];
    events.forEach((e) => window.addEventListener(e, reset, { passive: true }));
    reset();
    return () => { clearTimeout(timer); events.forEach((e) => window.removeEventListener(e, reset)); };
  }, [router]);

  const navList = (
    <nav className="space-y-1">
      {NAV.map(({ href, label, icon: Icon }) => (
        <Link key={href} href={href}
          className={clsx("flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition",
            isActive(path, href)
              ? "bg-navy-700 text-white dark:bg-navy-800"
              : "text-navy-100 hover:bg-navy-800/60 hover:text-white")}>
          <Icon className={clsx("h-5 w-5 shrink-0", isActive(path, href) && "text-accent-400")} aria-hidden />
          {label}
        </Link>
      ))}
    </nav>
  );

  const brand = (
    <div className="mb-6 px-2">
      <div className="text-lg font-bold text-white">Life Command Centre</div>
      <div className="text-[10px] font-semibold tracking-[0.18em] text-accent-400">FOCUS · BUILD · CONSOLIDATE · GROW</div>
    </div>
  );

  const footer = (
    <div className="mt-6 border-t border-navy-700 pt-4">
      <div className="mb-2 truncate px-2 text-xs text-navy-200">{userName}</div>
      <div className="flex items-center gap-2">
        <ThemeToggle />
        <form action="/auth/signout" method="post" className="flex-1">
          <button className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm text-navy-100 hover:bg-navy-800">
            <LogOut className="h-4 w-4" /> Sign out
          </button>
        </form>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen lg:flex">
      {/* Desktop sidebar */}
      <aside className="hidden w-72 shrink-0 flex-col bg-navy-900 p-4 lg:flex lg:sticky lg:top-0 lg:h-screen lg:overflow-y-auto dark:bg-navy-950 dark:border-r dark:border-navy-800">
        {brand}
        <div className="flex-1">{navList}</div>
        {footer}
      </aside>

      {/* Mobile top bar */}
      <header className="sticky top-0 z-30 flex items-center justify-between bg-navy-900 px-4 py-3 text-white lg:hidden">
        <div>
          <div className="text-base font-bold">Life Command Centre</div>
          <div className="text-[9px] font-semibold tracking-[0.18em] text-accent-400">FOCUS · BUILD · CONSOLIDATE · GROW</div>
        </div>
        <button aria-label="Open menu" onClick={() => setDrawer(true)} className="rounded-lg p-2 hover:bg-navy-800">
          <Menu className="h-6 w-6" />
        </button>
      </header>

      {/* Mobile drawer */}
      {drawer && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-black/50" onClick={() => setDrawer(false)} />
          <div className="absolute right-0 top-0 flex h-full w-80 max-w-[85vw] flex-col overflow-y-auto bg-navy-900 p-4">
            <div className="flex items-start justify-between">{brand}
              <button aria-label="Close menu" onClick={() => setDrawer(false)} className="rounded-lg p-2 text-white hover:bg-navy-800"><X className="h-5 w-5" /></button>
            </div>
            <div className="flex-1">{navList}</div>
            {footer}
          </div>
        </div>
      )}

      <main className="flex-1 px-4 pb-24 pt-4 sm:px-6 lg:px-10 lg:py-8 lg:pb-10">
        <div className="mx-auto max-w-7xl">{children}</div>
      </main>

      {/* Mobile bottom navigation */}
      <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-slate-200 bg-white pt-1 lg:hidden dark:border-navy-800 dark:bg-navy-900">
        {NAV.filter((n) => MOBILE_PRIMARY.includes(n.href)).map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href}
            className={clsx("flex flex-col items-center gap-0.5 py-1.5 text-[11px] font-medium",
              isActive(path, href) ? "text-accent-600 dark:text-accent-400" : "text-slate-500 dark:text-slate-400")}>
            <Icon className="h-5 w-5" />{label.replace("Personal ", "").replace("Daily ", "")}
          </Link>
        ))}
        <button onClick={() => setDrawer(true)} className="flex flex-col items-center gap-0.5 py-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
          <Menu className="h-5 w-5" />More
        </button>
      </nav>
    </div>
  );
}
