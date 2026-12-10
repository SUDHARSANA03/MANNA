import React from "react";
import {
  BarChart3,
  History,
  LayoutDashboard,
  LogOut,
  Settings,
  Table2,
  X,
} from "lucide-react";
import type { AppSettings, NavSection, User } from "../types";

interface SidebarProps {
  active: NavSection;
  onNavigate: (section: NavSection) => void;
  user: User;
  appSettings: AppSettings;
  onLogout: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: { id: NavSection; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "gold-entry", label: "Gold Entry", icon: Table2 },
  { id: "turnover", label: "Turnover", icon: BarChart3 },
  { id: "history", label: "History", icon: History },
  { id: "settings", label: "Settings", icon: Settings },
];

export const Sidebar: React.FC<SidebarProps> = ({
  active,
  onNavigate,
  user,
  appSettings,
  onLogout,
  mobileOpen,
  onCloseMobile,
}) => {
  const content = (
    <div className="flex h-full w-64 flex-col bg-charcoal-950 text-ivory-100 border-r border-charcoal-800">
      <div className="flex items-center justify-between border-b border-charcoal-800 px-5 py-5">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-gold-400/50 bg-gold-500/15 font-serif text-base font-bold text-gold-300">
            M
          </div>
          <div className="min-w-0">
            <div className="truncate text-base font-bold tracking-wide text-white">
              {appSettings.software_name}
            </div>
            <div className="truncate text-[11px] font-medium uppercase tracking-wider text-gold-300">
              {appSettings.company_name}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          className="rounded p-1 text-charcoal-500 hover:bg-charcoal-800 hover:text-white lg:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="px-4 pt-4 pb-2">
        <p className="px-2 text-[10px] font-semibold uppercase tracking-widest text-charcoal-500">
          Navigation
        </p>
      </div>

      <nav className="flex-1 space-y-1 px-3">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = active === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onNavigate(item.id);
                onCloseMobile();
              }}
              className={`flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium transition ${
                isActive
                  ? "bg-gold-500/15 text-gold-200 border border-gold-500/40"
                  : "text-charcoal-500 hover:bg-charcoal-900 hover:text-white border border-transparent"
              }`}
            >
              <Icon className={`h-4 w-4 shrink-0 ${isActive ? "text-gold-300" : "text-charcoal-500"}`} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="border-t border-charcoal-800 p-4">
        <div className="mb-3 rounded-md bg-charcoal-900 px-3 py-2.5 border border-charcoal-800">
          <div className="truncate text-sm font-medium text-white">{user.full_name}</div>
          <div className="flex items-center justify-between text-xs text-charcoal-500 mt-0.5">
            <span>@{user.username}</span>
            <span className="rounded bg-charcoal-800 px-1.5 py-0.5 text-[10px] uppercase tracking-wider text-gold-300">
              {user.role}
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="flex w-full items-center justify-center gap-2 rounded-md border border-charcoal-800 bg-charcoal-900 px-3 py-2 text-xs font-medium text-ivory-200 hover:bg-charcoal-800 hover:text-white transition"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block lg:shrink-0">{content}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div className="fixed inset-0 bg-charcoal-950/60" onClick={onCloseMobile} />
          <div className="relative z-50">{content}</div>
        </div>
      )}
    </>
  );
};

