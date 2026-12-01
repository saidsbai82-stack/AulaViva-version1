import React, { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Compass,
  Globe,
  Headphones,
  Sparkles,
  UserPlus,
  Video,
} from "lucide-react";
import { CEFR_LEVELS, LANGUAGE_OPTIONS, UI_STRINGS, tText } from "../i18n";
import type { CefrLevel, UiLanguage, UserProfile } from "../types";
import { BrandCrest } from "./BrandCrest";
import { PlacementTest } from "./PlacementTest";

interface OnboardingViewProps {
  existingUsers: UserProfile[];
  initialLanguage: UiLanguage;
  onRegister: (name: string, language: UiLanguage, level: CefrLevel) => void;
  onSelectExisting: (userId: string) => void;
  onQuickTrial: (language: UiLanguage) => void;
  onPreviewLanguageChange: (lang: UiLanguage) => void;
}

export const OnboardingView: React.FC<OnboardingViewProps> = ({
  existingUsers,
  initialLanguage,
  onRegister,
  onSelectExisting,
  onQuickTrial,
  onPreviewLanguageChange,
}) => {
  const [mode, setMode] = useState<"register" | "signin" | "placement">(
    existingUsers.length > 0 ? "signin" : "register"
  );
  const [name, setName] = useState("");
  const [language, setLanguage] = useState<UiLanguage>(initialLanguage);
  const [level, setLevel] = useState<CefrLevel>("A2");
  const [selectedExistingId, setSelectedExistingId] = useState<string>(
    existingUsers[0]?.id || ""
  );
  const [error, setError] = useState("");

  const isRtl = language === "ar";
  const t = UI_STRINGS.onboarding;

  const handleLangSelect = (lang: UiLanguage) => {
    setLanguage(lang);
    onPreviewLanguageChange(lang);
  };

  const handleRegisterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError(tText(t.nameRequired, language));
      return;
    }
    setError("");
    onRegister(name.trim(), language, level);
  };

  const handleSignInSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedExistingId) {
      onSelectExisting(selectedExistingId);
      return;
    }
    const matched = existingUsers.find(
      (u) => u.name.trim().toLowerCase() === name.trim().toLowerCase()
    );
    if (matched) {
      onSelectExisting(matched.id);
    } else if (name.trim()) {
      onRegister(name.trim(), language, level);
    } else {
      setError(tText(t.nameRequired, language));
    }
  };

  return (
    <div
      dir={isRtl ? "rtl" : "ltr"}
      className="min-h-screen bg-gradient-to-b from-blue-50/90 via-[#F8FAFC] to-violet-50/70 dark:from-slate-900 dark:via-[#0F172A] dark:to-indigo-950/50 flex flex-col justify-between p-4 sm:p-6 lg:p-10 transition-colors duration-300"
    >
      {/* Top Header */}
      <header className="w-full max-w-6xl mx-auto flex items-center justify-between gap-4 pb-6">
        <div className="flex items-center gap-2.5">
          <BrandCrest className="w-10 h-10" />
          <div>
            <span className="font-display font-extrabold text-xl tracking-tight text-slate-900 dark:text-white">
              Aula<span className="text-aulaviva-gradient">Viva</span>
            </span>
            <span className="block text-[10px] font-bold uppercase tracking-widest text-orange-500">
              Español A1 – B2
            </span>
          </div>
        </div>

        <div className="inline-flex items-center gap-1.5 px-3 py-2 rounded-2xl bg-white/90 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-slate-700 dark:text-slate-200 shadow-2xs">
          <Globe className="w-4 h-4 text-[#2563EB] dark:text-violet-400 shrink-0" />
          <label className="sr-only" htmlFor="quick-lang-select">
            {tText(t.languageLabel, language)}
          </label>
          <select
            id="quick-lang-select"
            value={language}
            onChange={(e) => handleLangSelect(e.target.value as UiLanguage)}
            className="bg-transparent text-xs font-bold focus:outline-none cursor-pointer"
          >
            {LANGUAGE_OPTIONS.map((opt) => (
              <option key={opt.code} value={opt.code} className="bg-white dark:bg-slate-800 text-slate-900 dark:text-white">
                {opt.code.toUpperCase()} · {opt.native}
              </option>
            ))}
          </select>
        </div>
      </header>

      {/* Main Content */}
      <main className="w-full max-w-6xl mx-auto my-auto screen-enter">
        {mode === "placement" ? (
          <div className="max-w-3xl mx-auto bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-700/80 rounded-3xl shadow-soft p-6 sm:p-8">
            <PlacementTest
              language={language}
              onApplyLevel={(lvl) => {
                setLevel(lvl);
                setMode("register");
              }}
              onBack={() => setMode("register")}
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            {/* Left Showcase Card: Custom Spanish Culture SVG Illustration */}
            <div className="lg:col-span-6 space-y-6 text-center lg:text-start">
              <div className="w-full max-w-md mx-auto lg:mx-0 rounded-3xl bg-gradient-to-br from-blue-600 via-indigo-600 to-violet-700 p-6 shadow-xl shadow-indigo-600/20 relative overflow-hidden flex flex-col justify-between text-white aspect-[1.2/1]">
                <div className="absolute -right-8 -top-8 w-36 h-36 rounded-full bg-orange-400/25 blur-xl" />
                <div className="absolute -left-10 -bottom-10 w-40 h-40 rounded-full bg-cyan-400/20 blur-xl" />

                {/* Floating Conversation Badges */}
                <div dir="ltr" className="relative z-10 flex items-center justify-between gap-2">
                  <span className="px-3 py-1 rounded-full bg-white/15 backdrop-blur-md text-xs font-semibold flex items-center gap-1.5 border border-white/20">
                    <span className="w-2 h-2 rounded-full bg-orange-400" />
                    ¡Hola! ¿Qué tal?
                  </span>
                  <span className="px-2.5 py-1 rounded-xl bg-orange-500 text-white text-xs font-bold shadow-md">
                    A1 → B2
                  </span>
                </div>

                {/* Custom SVG Scene: Sun, Spanish Arches, Open Book & ¡Ñ! */}
                <div className="relative z-10 my-2 flex justify-center animate-float">
                  <svg viewBox="0 0 280 145" className="w-full h-36 sm:h-40 drop-shadow-md">
                    <circle cx="222" cy="36" r="22" fill="#F97316" />
                    <circle cx="222" cy="36" r="29" fill="#F97316" fillOpacity="0.25" />
                    <path
                      d="M46 44c0-7 6-12 13-12 5 0 9 3 11 7 2-1 4-1 6-1 6 0 11 5 11 11H46v-5z"
                      fill="#FFFFFF"
                      fillOpacity="0.85"
                    />
                    <rect
                      x="35"
                      y="65"
                      width="145"
                      height="68"
                      rx="14"
                      fill="#FFFFFF"
                      fillOpacity="0.16"
                      stroke="#FFFFFF"
                      strokeOpacity="0.3"
                      strokeWidth="1.5"
                    />
                    <path d="M55 133V95c0-11 9-20 20-20s20 9 20 20v38" fill="#1E3A8A" fillOpacity="0.55" />
                    <path d="M115 133V95c0-11 9-20 20-20s20 9 20 20v38" fill="#1E3A8A" fillOpacity="0.55" />
                    <path d="M135 112c16-7 34-7 50 0v22c-16-7-34-7-50 0v-22z" fill="#FFFFFF" />
                    <path d="M185 112c16-7 34-7 50 0v22c-16-7-34-7-50 0v-22z" fill="#F1F5F9" />
                    <line x1="185" y1="112" x2="185" y2="134" stroke="#CBD5E1" strokeWidth="2" />
                    <rect x="192" y="64" width="54" height="32" rx="12" fill="#FFFFFF" />
                    <text
                      x="219"
                      y="85"
                      textAnchor="middle"
                      fill="#6D28D9"
                      fontFamily="Plus Jakarta Sans, sans-serif"
                      fontWeight="800"
                      fontSize="16"
                    >
                      ¡Ñ! ES
                    </text>
                  </svg>
                </div>

                {/* Bottom Capability Tags */}
                <div className="relative z-10 flex items-center justify-between text-[11px] text-blue-100 font-semibold">
                  <span className="flex items-center gap-1">
                    <Headphones className="w-3.5 h-3.5 text-orange-300" />
                    {tText(UI_STRINGS.nav.listening, language)}
                  </span>
                  <span className="flex items-center gap-1">
                    <Video className="w-3.5 h-3.5 text-orange-300" />
                    {tText(UI_STRINGS.nav.videos, language)}
                  </span>
                  <span className="flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5 text-orange-300" />
                    126 {tText(UI_STRINGS.grammar.unitsAvailable, language)}
                  </span>
                </div>
              </div>

              <div className="space-y-2.5 max-w-md mx-auto lg:mx-0">
                <h1 className="font-display text-3xl sm:text-4xl font-extrabold leading-tight text-slate-900 dark:text-white text-balance">
                  {language === "ar" ? (
                    <>
                      عِش الإسبانية،
                      <br />
                      <span className="text-aulaviva-gradient">وتعلّم كل يوم</span>
                    </>
                  ) : language === "en" ? (
                    <>
                      Live Spanish,
                      <br />
                      <span className="text-aulaviva-gradient">learn every day</span>
                    </>
                  ) : language === "fr" ? (
                    <>
                      Vivez l&apos;espagnol,
                      <br />
                      <span className="text-aulaviva-gradient">apprenez chaque jour</span>
                    </>
                  ) : (
                    <>
                      Vive el español,
                      <br />
                      <span className="text-aulaviva-gradient">aprende cada día</span>
                    </>
                  )}
                </h1>
                <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
                  {tText(t.subheadline, language)}
                </p>
              </div>
            </div>

            {/* Right Interactive Auth & Setup Card */}
            <div className="lg:col-span-6">
              <div className="max-w-lg mx-auto bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-700/80 rounded-3xl shadow-soft p-6 sm:p-7 space-y-5">
                {/* Tabs when existing local profiles exist */}
                {existingUsers.length > 0 && (
                  <div className="grid grid-cols-2 p-1.5 rounded-2xl bg-slate-100 dark:bg-slate-900">
                    <button
                      type="button"
                      onClick={() => {
                        setError("");
                        setMode("signin");
                      }}
                      className={`py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        mode === "signin"
                          ? "bg-white dark:bg-slate-700 text-[#2563EB] dark:text-white shadow-xs"
                          : "text-slate-500 dark:text-slate-400"
                      }`}
                    >
                      {tText(t.loginButton, language)}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setError("");
                        setMode("register");
                      }}
                      className={`py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        mode === "register"
                          ? "bg-white dark:bg-slate-700 text-[#7C3AED] dark:text-white shadow-xs"
                          : "text-slate-500 dark:text-slate-400"
                      }`}
                    >
                      {tText(t.startButton, language)}
                    </button>
                  </div>
                )}

                {mode === "signin" && existingUsers.length > 0 ? (
                  <form onSubmit={handleSignInSubmit} className="space-y-4">
                    <div>
                      <h2 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
                        {tText(t.existingProfiles, language)}
                      </h2>
                    </div>

                    <div className="space-y-2 max-h-56 overflow-y-auto">
                      {existingUsers.map((u) => {
                        const selected = selectedExistingId === u.id;
                        return (
                          <button
                            key={u.id}
                            type="button"
                            onClick={() => setSelectedExistingId(u.id)}
                            className={`w-full p-3.5 rounded-2xl border text-start transition-all flex items-center justify-between gap-3 cursor-pointer ${
                              selected
                                ? "bg-blue-50/80 dark:bg-blue-950/40 border-[#2563EB] text-slate-900 dark:text-white"
                                : "bg-slate-50 dark:bg-slate-900 border-slate-200/80 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:border-blue-300"
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="text-sm font-bold truncate">{u.name}</div>
                              <div className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular mt-0.5">
                                {u.level} · {u.stats.xp} XP
                              </div>
                            </div>
                            {selected && (
                              <Check className="w-4 h-4 text-[#2563EB] dark:text-blue-400 shrink-0" />
                            )}
                          </button>
                        );
                      })}
                    </div>

                    <button
                      type="submit"
                      className="w-full py-3.5 px-5 rounded-2xl bg-aulaviva-gradient text-white font-display font-bold text-sm shadow-lg shadow-blue-600/25 hover:opacity-95 transition flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <span>{tText(t.loginButton, language)}</span>
                      {isRtl ? <ArrowLeft className="w-4 h-4" /> : <ArrowRight className="w-4 h-4" />}
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleRegisterSubmit} className="space-y-4">
                    <div>
                      <label
                        htmlFor="reg-name"
                        className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5"
                      >
                        {tText(t.nameLabel, language)}
                      </label>
                      <input
                        id="reg-name"
                        type="text"
                        value={name}
                        onChange={(e) => {
                          setName(e.target.value);
                          if (error) setError("");
                        }}
                        placeholder={tText(t.namePlaceholder, language)}
                        className="w-full px-4 py-3 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                      />
                      {error && (
                        <p className="mt-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400">
                          {error}
                        </p>
                      )}
                    </div>

                    <div>
                      <span className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                        {tText(t.languageLabel, language)}
                      </span>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {LANGUAGE_OPTIONS.map((opt) => {
                          const active = language === opt.code;
                          return (
                            <button
                              key={opt.code}
                              type="button"
                              onClick={() => handleLangSelect(opt.code)}
                              className={`px-3 py-2 rounded-xl border text-xs font-bold transition-all flex items-center justify-between whitespace-nowrap cursor-pointer ${
                                active
                                  ? "bg-[#2563EB] text-white border-[#2563EB] shadow-xs"
                                  : "bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-blue-400"
                              }`}
                            >
                              <span>{opt.native}</span>
                              {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <span className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                        {tText(t.levelLabel, language)}
                      </span>
                      <div className="grid grid-cols-4 gap-2">
                        {CEFR_LEVELS.map((lvl) => {
                          const active = level === lvl.code;
                          return (
                            <button
                              key={lvl.code}
                              type="button"
                              onClick={() => setLevel(lvl.code)}
                              title={tText(lvl.desc, language)}
                              className={`py-2.5 px-2 rounded-xl border text-center transition-all cursor-pointer ${
                                active
                                  ? "bg-aulaviva-gradient border-transparent text-white font-extrabold shadow-md shadow-blue-600/20"
                                  : "bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-blue-400"
                              }`}
                            >
                              <div className="text-sm font-mono-tabular font-bold">{lvl.code}</div>
                            </button>
                          );
                        })}
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
                        {tText(CEFR_LEVELS.find((l) => l.code === level)!.desc, language)}
                      </p>
                    </div>

                    <button
                      type="submit"
                      className="w-full py-3.5 px-6 bg-aulaviva-gradient hover:opacity-95 text-white font-display font-bold text-sm rounded-2xl shadow-lg shadow-blue-600/25 transition-all flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <UserPlus className="w-4 h-4 shrink-0" />
                      <span>{tText(t.startButton, language)}</span>
                      {isRtl ? (
                        <ArrowLeft className="w-4 h-4 shrink-0" />
                      ) : (
                        <ArrowRight className="w-4 h-4 shrink-0" />
                      )}
                    </button>
                  </form>
                )}

                {/* Secondary Actions: 40-Question Placement Test + Quick Trial */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-700">
                  <button
                    type="button"
                    onClick={() => setMode("placement")}
                    className="p-3.5 rounded-2xl bg-violet-50 dark:bg-violet-950/50 border border-violet-200/80 dark:border-violet-800/60 text-start hover:border-[#7C3AED] transition-colors cursor-pointer space-y-1"
                  >
                    <div className="flex items-center gap-2 text-xs font-extrabold text-[#7C3AED] dark:text-violet-400">
                      <Compass className="w-4 h-4 shrink-0" />
                      <span>{tText(t.placementTitle, language)}</span>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
                      {tText(t.placementSub, language)}
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => onQuickTrial(language)}
                    className="p-3.5 rounded-2xl bg-orange-50 dark:bg-orange-950/40 border border-orange-200/80 dark:border-orange-800/60 text-start hover:border-orange-400 transition-colors cursor-pointer space-y-1"
                  >
                    <div className="flex items-center gap-2 text-xs font-extrabold text-orange-600 dark:text-orange-400">
                      <Sparkles className="w-4 h-4 shrink-0" />
                      <span>{tText(t.trialTitle, language)}</span>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
                      {tText(t.trialSub, language)}
                    </p>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      <footer className="w-full max-w-6xl mx-auto pt-6 text-center text-xs text-slate-400 dark:text-slate-500">
        AulaViva · A1 – B2
      </footer>
    </div>
  );
};
