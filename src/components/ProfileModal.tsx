import React, { useState } from "react";
import { Check, Compass, Moon, RotateCcw, Sun, UserPlus, X } from "lucide-react";
import { CEFR_LEVELS, LANGUAGE_OPTIONS, UI_STRINGS, tText } from "../i18n";
import { buildDefaultDailyTasks, createEmptyStats } from "../storage";
import type { CefrLevel, UiLanguage, UserProfile } from "../types";
import { PlacementTest } from "./PlacementTest";

interface ProfileModalProps {
  user: UserProfile;
  allUsers: UserProfile[];
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onClose: () => void;
  onUpdateUser: (updated: UserProfile) => void;
  onSwitchUser: (userId: string) => void;
  onCreateNewUser: () => void;
}

export const ProfileModal: React.FC<ProfileModalProps> = ({
  user,
  allUsers,
  darkMode,
  onToggleDarkMode,
  onClose,
  onUpdateUser,
  onSwitchUser,
  onCreateNewUser,
}) => {
  const [name, setName] = useState(user.name);
  const [language, setLanguage] = useState<UiLanguage>(user.language);
  const [level, setLevel] = useState<CefrLevel>(user.level);
  const [confirmReset, setConfirmReset] = useState(false);
  const [showPlacement, setShowPlacement] = useState(false);

  const t = UI_STRINGS.profile;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim() || user.name;
    const levelChanged = level !== user.level;
    onUpdateUser({
      ...user,
      name: trimmed,
      language,
      level,
      dailyTasks: levelChanged
        ? [...buildDefaultDailyTasks(level), ...user.dailyTasks.filter((dt) => dt.isCustom)]
        : user.dailyTasks,
    });
    onClose();
  };

  const handleReset = () => {
    if (!confirmReset) {
      setConfirmReset(true);
      return;
    }
    onUpdateUser({
      ...user,
      dailyTasks: buildDefaultDailyTasks(level),
      stats: createEmptyStats(),
    });
    setConfirmReset(false);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div
        className={`bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-700 rounded-3xl w-full ${
          showPlacement ? "max-w-3xl" : "max-w-xl"
        } max-h-[90vh] overflow-y-auto p-6 space-y-6 shadow-2xl screen-enter`}
      >
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-700">
          <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
            {tText(t.modalTitle, user.language)}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={tText(t.close, user.language)}
            className="p-2 rounded-2xl text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {showPlacement ? (
          <PlacementTest
            language={language}
            onApplyLevel={(recommended) => {
              setLevel(recommended);
              setShowPlacement(false);
            }}
            onBack={() => setShowPlacement(false)}
          />
        ) : (
          <>
            <form onSubmit={handleSave} className="space-y-5">
              <div>
                <label htmlFor="edit-name" className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  {tText(UI_STRINGS.onboarding.nameLabel, user.language)}
                </label>
                <input
                  id="edit-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-4 py-2.5 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                />
              </div>

              <div>
                <span className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  {tText(UI_STRINGS.onboarding.languageLabel, user.language)}
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {LANGUAGE_OPTIONS.map((opt) => (
                    <button
                      key={opt.code}
                      type="button"
                      onClick={() => setLanguage(opt.code)}
                      className={`px-3 py-2 text-xs font-bold rounded-xl border transition-all flex items-center justify-between cursor-pointer ${
                        language === opt.code
                          ? "bg-[#2563EB] text-white border-[#2563EB] shadow-xs"
                          : "bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-blue-400"
                      }`}
                    >
                      <span>{opt.native}</span>
                      {language === opt.code && <Check className="w-3.5 h-3.5" />}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    {tText(UI_STRINGS.onboarding.levelLabel, user.language)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowPlacement(true)}
                    className="text-xs font-bold text-[#7C3AED] dark:text-violet-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Compass className="w-3.5 h-3.5" />
                    <span>{tText(t.retakePlacement, language)}</span>
                  </button>
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {CEFR_LEVELS.map((lvl) => (
                    <button
                      key={lvl.code}
                      type="button"
                      onClick={() => setLevel(lvl.code)}
                      className={`py-2.5 text-sm font-mono-tabular font-extrabold rounded-xl border transition-all cursor-pointer ${
                        level === lvl.code
                          ? "bg-aulaviva-gradient text-white border-transparent shadow-md shadow-blue-600/20"
                          : "bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-blue-400"
                      }`}
                    >
                      {lvl.code}
                    </button>
                  ))}
                </div>
              </div>

              {/* Modo oscuro inside Configuración */}
              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-violet-100 dark:bg-violet-950/70 flex items-center justify-center text-[#7C3AED] dark:text-violet-400 shrink-0">
                    {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900 dark:text-white">
                      {tText(t.darkMode, user.language)}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {darkMode
                        ? tText(t.darkModeOn, user.language)
                        : tText(t.darkModeOff, user.language)}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={darkMode}
                  aria-label={tText(t.darkMode, user.language)}
                  onClick={onToggleDarkMode}
                  className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                    darkMode
                      ? "bg-[#7C3AED]"
                      : "bg-slate-300 dark:bg-slate-600"
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${
                      darkMode
                        ? "ltr:translate-x-6 rtl:-translate-x-6"
                        : "ltr:translate-x-1 rtl:-translate-x-1"
                    }`}
                  />
                </button>
              </div>

              <button
                type="submit"
                className="w-full py-3 px-4 bg-aulaviva-gradient hover:opacity-95 text-white text-sm font-display font-bold rounded-2xl shadow-lg shadow-blue-600/20 transition-all cursor-pointer"
              >
                {tText(t.saveChanges, user.language)}
              </button>
            </form>

            {/* Local User Profiles Switcher */}
            <div className="pt-5 border-t border-slate-100 dark:border-slate-700 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  {tText(t.switchUser, user.language)}
                </span>
                <button
                  type="button"
                  onClick={onCreateNewUser}
                  className="text-xs font-bold text-[#2563EB] dark:text-blue-400 hover:underline flex items-center gap-1.5 cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>{tText(t.newUser, user.language)}</span>
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {allUsers.map((u) => {
                  const isCurrent = u.id === user.id;
                  return (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => {
                        onSwitchUser(u.id);
                        onClose();
                      }}
                      className={`p-3 rounded-2xl border text-start transition-colors flex items-center justify-between cursor-pointer ${
                        isCurrent
                          ? "border-[#2563EB] bg-blue-50/70 dark:bg-blue-950/40"
                          : "border-slate-200 dark:border-slate-700 hover:border-blue-300"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-slate-900 dark:text-white truncate">{u.name}</div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
                          {u.level} · {u.stats.xp} XP
                        </div>
                      </div>
                      {isCurrent && <Check className="w-4 h-4 text-[#2563EB] dark:text-blue-400 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 dark:border-slate-700 flex justify-between items-center">
              <button
                type="button"
                onClick={handleReset}
                className={`px-3.5 py-2 text-xs font-bold rounded-xl border transition-colors flex items-center gap-1.5 cursor-pointer ${
                  confirmReset
                    ? "bg-rose-600 text-white border-rose-600"
                    : "text-rose-600 dark:text-rose-400 border-rose-200 dark:border-rose-800/60 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                }`}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>
                  {confirmReset
                    ? tText(t.confirmReset, user.language)
                    : tText(t.resetProgress, user.language)}
                </span>
              </button>

              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-bold text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                {tText(t.close, user.language)}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
