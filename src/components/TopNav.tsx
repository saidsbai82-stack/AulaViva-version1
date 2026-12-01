import React, { useState } from "react";
import {
  BookOpen,
  FileText,
  Flame,
  Headphones,
  Home,
  LogOut,
  Menu,
  PenTool,
  Star,
  User,
  Video,
  X,
} from "lucide-react";
import { UI_STRINGS, tText } from "../i18n";
import type { NavSection, UserProfile } from "../types";
import { BrandCrest } from "./BrandCrest";

interface TopNavProps {
  user: UserProfile;
  activeSection: NavSection;
  onNavigate: (section: NavSection) => void;
  onOpenProfileModal: () => void;
  onLogout: () => void;
}

const MODULE_NAV_ITEMS: {
  id: Exclude<NavSection, "dashboard">;
  key: keyof typeof UI_STRINGS.nav;
  icon: React.FC<{ className?: string }>;
  accentBg: string;
}[] = [
  { id: "grammar", key: "grammar", icon: BookOpen, accentBg: "bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400" },
  { id: "reading", key: "reading", icon: FileText, accentBg: "bg-violet-50 dark:bg-violet-950/60 text-[#7C3AED] dark:text-violet-400" },
  { id: "listening", key: "listening", icon: Headphones, accentBg: "bg-blue-50 dark:bg-blue-950/60 text-[#2563EB] dark:text-blue-400" },
  { id: "production", key: "production", icon: PenTool, accentBg: "bg-orange-50 dark:bg-orange-950/60 text-orange-600 dark:text-orange-400" },
  { id: "videos", key: "videos", icon: Video, accentBg: "bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400" },
];

const DRAWER_NAV_ITEMS: {
  id: NavSection;
  key: keyof typeof UI_STRINGS.nav;
  icon: React.FC<{ className?: string }>;
  accentBg: string;
}[] = [
  { id: "dashboard", key: "dashboard", icon: Home, accentBg: "bg-blue-50 dark:bg-blue-950/60 text-[#2563EB] dark:text-blue-400" },
  ...MODULE_NAV_ITEMS,
];

export const TopNav: React.FC<TopNavProps> = ({
  user,
  activeSection,
  onNavigate,
  onOpenProfileModal,
  onLogout,
}) => {
  const [drawerOpen, setDrawerOpen] = useState(false);

  const handleSelect = (section: NavSection) => {
    onNavigate(section);
    setDrawerOpen(false);
  };

  return (
    <>
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800 transition-colors">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          {/* Zone 1: Brand Crest + AulaViva Wordmark */}
          <button
            type="button"
            onClick={() => handleSelect("dashboard")}
            className="flex items-center gap-2.5 text-start whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] rounded-xl"
          >
            <BrandCrest className="w-9 h-9" />
            <div className="leading-tight">
              <span className="font-display font-extrabold text-xl tracking-tight text-slate-900 dark:text-white">
                Aula<span className="text-aulaviva-gradient">Viva</span>
              </span>
              <span className="hidden sm:block text-[10px] font-bold uppercase tracking-widest text-orange-500">
                Español A1 – B2
              </span>
            </div>
          </button>

          {/* Zone 2: Quick Stats + Active User Pill + Drawer Trigger */}
          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden sm:flex items-center gap-2.5 text-xs font-mono-tabular font-bold bg-orange-50 dark:bg-orange-950/50 border border-orange-200/80 dark:border-orange-800/60 rounded-2xl px-3 py-1.5 whitespace-nowrap shrink-0">
              <span className="inline-flex items-center gap-1 text-orange-600 dark:text-orange-400">
                <Flame className="w-3.5 h-3.5 fill-orange-500 text-orange-500" />
                {user.stats.streakDays}
              </span>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
              <span className="inline-flex items-center gap-1 text-[#2563EB] dark:text-blue-400">
                <Star className="w-3.5 h-3.5" />
                {user.stats.xp} XP
              </span>
            </div>

            <button
              type="button"
              onClick={onOpenProfileModal}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-2xl bg-slate-50 dark:bg-slate-800 hover:bg-blue-50/70 dark:hover:bg-slate-700 border border-slate-200/80 dark:border-slate-700 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <User className="w-4 h-4 text-[#2563EB] dark:text-violet-400 shrink-0" />
              <span className="max-w-[96px] truncate">{user.name}</span>
              <span className="px-1.5 py-0.5 rounded-lg bg-blue-100/80 dark:bg-violet-950/70 font-mono-tabular text-[11px] font-bold text-[#2563EB] dark:text-violet-300">
                {user.level}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label={tText(UI_STRINGS.profile.menuLabel, user.language)}
              className="p-2.5 rounded-2xl bg-aulaviva-gradient hover:opacity-95 text-white shadow-md shadow-blue-600/20 transition-all cursor-pointer shrink-0"
            >
              <Menu className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Persistent Bottom Navigation Bar — 5 Learning Modules (Mobile & Desktop) */}
      <nav
        aria-label="Modules navigation"
        className="fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200/80 dark:border-slate-800 px-1.5 sm:px-4 py-1.5 sm:py-2 transition-colors shadow-[0_-6px_24px_-8px_rgba(15,23,42,0.12)]"
      >
        <div className="grid grid-cols-5 items-stretch gap-1 sm:gap-2 max-w-5xl mx-auto">
          {MODULE_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            const label = tText(UI_STRINGS.nav[item.key], user.language);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                className={`flex flex-col items-center justify-center gap-1 py-1 sm:py-1.5 px-1 sm:px-2 rounded-2xl transition-all cursor-pointer ${
                  active
                    ? "bg-blue-50/90 dark:bg-violet-950/70 text-[#2563EB] dark:text-violet-300 shadow-2xs"
                    : "text-slate-500 dark:text-slate-400 hover:text-[#2563EB] dark:hover:text-violet-300 hover:bg-slate-50 dark:hover:bg-slate-800/60"
                }`}
              >
                <div
                  className={`px-2.5 sm:px-3 py-0.5 sm:py-1 rounded-full transition-colors ${
                    active ? "bg-blue-100/90 dark:bg-violet-900/80" : ""
                  }`}
                >
                  <Icon className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
                </div>
                <span className="text-[10px] sm:text-xs font-semibold leading-tight text-center line-clamp-2">
                  {label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Slide-out Navigation Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/60 backdrop-blur-xs">
          <div
            className="flex-1"
            onClick={() => setDrawerOpen(false)}
            aria-hidden="true"
          />
          <aside className="w-full max-w-sm bg-[#F8FAFC] dark:bg-[#0F172A] border-s border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col h-full overflow-y-auto">
            {/* Drawer Header */}
            <div className="bg-aulaviva-gradient p-5 flex items-center justify-between gap-3 text-white">
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label={tText(UI_STRINGS.profile.close, user.language)}
                className="w-9 h-9 rounded-2xl bg-white/15 hover:bg-white/25 flex items-center justify-center text-white transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>

              <div className="flex items-center gap-3 min-w-0">
                <div className="text-end min-w-0">
                  <div className="text-sm font-bold text-white truncate">{user.name}</div>
                  <div className="text-xs font-mono-tabular text-blue-100">
                    {user.level} · {user.stats.xp} XP
                  </div>
                </div>
                <BrandCrest className="w-11 h-11" />
              </div>
            </div>

            {/* Drawer Navigation Cards */}
            <div className="p-4 space-y-2.5 flex-1">
              {DRAWER_NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelect(item.id)}
                    className={`w-full p-3.5 rounded-2xl border text-start transition-all flex items-center justify-between gap-3 cursor-pointer ${
                      active
                        ? "bg-blue-50 dark:bg-violet-950/60 border-[#2563EB] dark:border-violet-500 text-slate-900 dark:text-white shadow-soft"
                        : "bg-white dark:bg-slate-800 border-slate-100 dark:border-slate-700/80 text-slate-800 dark:text-slate-100 hover:border-blue-300 dark:hover:border-violet-600"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-bold truncate">
                        {tText(UI_STRINGS.nav[item.key], user.language)}
                      </div>
                    </div>
                    <div className={`w-10 h-10 rounded-2xl ${item.accentBg} flex items-center justify-center shrink-0`}>
                      <Icon className="w-5 h-5" />
                    </div>
                  </button>
                );
              })}

              {/* Profile / Configuration Settings Card */}
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  onOpenProfileModal();
                }}
                className="w-full p-3.5 rounded-2xl bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-700/80 hover:border-blue-300 dark:hover:border-violet-600 text-start transition-all flex items-center justify-between gap-3 cursor-pointer"
              >
                <div className="text-sm font-bold text-slate-900 dark:text-white">
                  {tText(UI_STRINGS.profile.modalTitle, user.language)}
                </div>
                <div className="w-10 h-10 rounded-2xl bg-slate-100 dark:bg-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 shrink-0">
                  <User className="w-5 h-5" />
                </div>
              </button>
            </div>

            {/* Sign Out Footer */}
            <div className="p-4 border-t border-slate-200/80 dark:border-slate-800">
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  onLogout();
                }}
                className="w-full p-3.5 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 hover:border-rose-400 text-start transition-colors flex items-center justify-between gap-3 cursor-pointer"
              >
                <span className="text-sm font-bold text-rose-600 dark:text-rose-400">
                  {tText(UI_STRINGS.profile.logout, user.language)}
                </span>
                <div className="w-10 h-10 rounded-2xl bg-rose-50 dark:bg-rose-950/60 flex items-center justify-center text-rose-600 dark:text-rose-400 shrink-0">
                  <LogOut className="w-5 h-5" />
                </div>
              </button>
            </div>
          </aside>
        </div>
      )}
    </>
  );
};
