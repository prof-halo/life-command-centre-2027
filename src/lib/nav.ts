import {
  LayoutDashboard, Target, ListChecks, CalendarDays, GraduationCap, Wallet, Building2,
  HeartHandshake, Activity, FolderKanban, BarChart3, Bell, Settings,
} from "lucide-react";

export const NAV = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/goals", label: "My Goals", icon: Target },
  { href: "/planner", label: "Daily Planner", icon: ListChecks },
  { href: "/calendar", label: "Calendar", icon: CalendarDays },
  { href: "/academic", label: "Academic & Career", icon: GraduationCap },
  { href: "/finance", label: "Personal Finance", icon: Wallet },
  { href: "/business", label: "Businesses", icon: Building2 },
  { href: "/family", label: "Family & Responsibilities", icon: HeartHandshake },
  { href: "/health", label: "Health & Habits", icon: Activity },
  { href: "/projects", label: "Projects", icon: FolderKanban },
  { href: "/reports", label: "Reports & Analytics", icon: BarChart3 },
  { href: "/notifications", label: "Notifications", icon: Bell },
  { href: "/settings", label: "Settings", icon: Settings },
] as const;

/** Shown in the Android bottom bar; the rest live in the "More" drawer. */
export const MOBILE_PRIMARY = ["/", "/goals", "/planner", "/finance"];
