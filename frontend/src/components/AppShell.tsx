import { Link, NavLink, Outlet } from "react-router-dom";
import {
  LayoutDashboard,
  Mic,
  Plus,
  ShieldCheck,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import { cn } from "../lib/cn";
import { AppLogo } from "./AppLogo";
import { PreviewBadge } from "./PreviewBadge";

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { to: "/", label: "Overview", icon: LayoutDashboard, end: true },
  { to: "/meetings/new", label: "New recording", icon: Mic },
];

const navLinkClass = ({ isActive }: { isActive: boolean }): string =>
  cn(
    "group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
    isActive
      ? "bg-white/[0.09] text-white shadow-inner-line"
      : "text-white/50 hover:bg-white/[0.05] hover:text-white/90",
  );

const SidebarContent = () => (
  <>
    <Link to="/" className="inline-flex rounded-lg" aria-label="MeetBrief home">
      <AppLogo light />
    </Link>

    <Link
      to="/meetings/new"
      className="mt-8 flex h-11 items-center justify-center gap-2 rounded-xl bg-white text-sm font-semibold text-ink-950 shadow-lg shadow-black/20 transition-transform hover:-translate-y-0.5 active:translate-y-0"
    >
      <Plus className="h-4 w-4" />
      New recording
    </Link>

    <nav className="mt-8 space-y-1" aria-label="Primary">
      <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-white/30">
        Workspace
      </p>
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink key={item.to} to={item.to} end={item.end} className={navLinkClass}>
            {({ isActive }) => (
              <>
                <Icon className="h-[17px] w-[17px] shrink-0" />
                <span className="flex-1">{item.label}</span>
                <span
                  className={cn(
                    "h-1.5 w-1.5 rounded-full bg-brand-400 transition-opacity",
                    isActive ? "opacity-100" : "opacity-0",
                  )}
                />
              </>
            )}
          </NavLink>
        );
      })}
    </nav>

    <div className="mt-auto space-y-3 pt-8">
      <PreviewBadge className="border-white/10 bg-white/[0.05] text-white/60" />
      <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
        <div className="flex items-center gap-3">
          <span className="grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br from-brand-400 to-brand-700 text-[11px] font-bold text-white ring-1 ring-white/20">
            VW
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-white">Vinxa Workspace</p>
            <p className="text-[11px] text-white/40">Private session</p>
          </div>
        </div>
        <div className="mt-3.5 flex items-center gap-1.5 border-t border-white/10 pt-3 text-[11px] text-white/40">
          <ShieldCheck className="h-3.5 w-3.5" />
          Server-issued session
        </div>
      </div>
      <p className="flex items-center gap-1.5 px-1 text-[10px] text-white/25">
        <Sparkles className="h-3 w-3" />
        Built for clear conversations
      </p>
    </div>
  </>
);

export const AppShell = () => (
  <div className="min-h-screen bg-canvas">
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-[272px] flex-col bg-ink-950 px-5 py-6 lg:flex">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-[radial-gradient(circle_at_20%_0%,rgba(99,102,241,0.18),transparent_65%)]" />
      <div className="relative flex min-h-0 flex-1 flex-col">
        <SidebarContent />
      </div>
    </aside>

    <header className="sticky top-0 z-30 border-b border-white/10 bg-ink-950/95 backdrop-blur lg:hidden">
      <div className="flex h-16 items-center justify-between px-4 sm:px-6">
        <Link to="/" aria-label="MeetBrief home">
          <AppLogo light />
        </Link>
        <Link
          to="/meetings/new"
          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-white px-3 text-[13px] font-semibold text-ink-950"
        >
          <Plus className="h-3.5 w-3.5" />
          New
        </Link>
      </div>
      <nav className="flex gap-1 px-4 pb-3 sm:px-6" aria-label="Primary mobile">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cn(
                  "inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-colors",
                  isActive ? "bg-white/10 text-white" : "text-white/45 hover:text-white/80",
                )
              }
            >
              <Icon className="h-3.5 w-3.5" />
              {item.label}
            </NavLink>
          );
        })}
      </nav>
    </header>

    <main className="lg:pl-[272px]">
      <div className="mx-auto w-full max-w-[1280px] px-4 py-6 sm:px-6 lg:px-10 lg:py-10">
        <Outlet />
      </div>
    </main>
  </div>
);
