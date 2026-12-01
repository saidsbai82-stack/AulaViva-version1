import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Eye,
  EyeOff,
  RotateCcw,
  Search,
  Volume2,
  XCircle,
} from "lucide-react";
import { GRAMMAR_LESSONS } from "../data/curriculum";
import { UI_STRINGS, tText } from "../i18n";
import { markDailyTaskBySection, recordActivity } from "../storage";
import type {
  BookExerciseItem,
  BookExerciseSection,
  CefrLevel,
  GrammarLesson,
  UserProfile,
} from "../types";
import { speakSpanish } from "../utils/speech";

interface GrammarViewProps {
  user: UserProfile;
  initialLevelFilter?: "all" | CefrLevel;
  onUpdateUser: (updated: UserProfile) => void;
}

const LEVEL_FILTERS: Array<"all" | CefrLevel> = ["all", "A1", "A2", "B1", "B2"];

function normalizeBookValue(
  raw: string,
  opts?: { strictAccents?: boolean; strictCase?: boolean }
): string {
  let s = raw
    .trim()
    .replace(/^–\s*/, "")
    .replace(/[.,!?;:¿¡"«»()]/g, "")
    .replace(/\s+/g, " ");
  if (
    s === "∅" ||
    s === "0" ||
    s === "-" ||
    s.toLowerCase() === "nada" ||
    s.toLowerCase() === "sin artículo" ||
    s.toLowerCase() === "sin articulo"
  ) {
    s = "Ø";
  }
  if (!opts?.strictCase) {
    s = s.toLowerCase();
  }
  return s;
}

function formatSolucionario(answer: string): string {
  return answer
    .split(" || ")
    .map((variant) => variant.split(" | ").join(" · "))
    .join("  /  ");
}

function getGradableItemCount(lesson: GrammarLesson): number {
  const secs = lesson.bookSections || [];
  return secs.reduce(
    (sum, sec) => sum + sec.items.filter((item) => !item.isExample).length,
    0
  );
}

function renderFormattedText(text: string): React.ReactNode {
  const parts = text.split(/(\[[^\]]+\])/g);
  return parts.map((part, idx) => {
    if (part.startsWith("[") && part.endsWith("]")) {
      return (
        <span
          key={idx}
          className="underline decoration-[#2563EB]/70 dark:decoration-blue-400/80 decoration-2 underline-offset-4 font-semibold text-slate-900 dark:text-white"
        >
          {part.slice(1, -1)}
        </span>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export const GrammarView: React.FC<GrammarViewProps> = ({
  user,
  initialLevelFilter = "all",
  onUpdateUser,
}) => {
  const [levelFilter, setLevelFilter] = useState<"all" | CefrLevel>(initialLevelFilter);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedLesson, setSelectedLesson] = useState<GrammarLesson | null>(null);
  const [activeTab, setActiveTab] = useState<"explain" | "practice">("explain");
  const [activeSectionFilter, setActiveSectionFilter] = useState<string>("all");

  const [partAnswers, setPartAnswers] = useState<Record<string, string>>({});
  const [orderAnswers, setOrderAnswers] = useState<Record<string, string[]>>({});
  const [checkedSections, setCheckedSections] = useState<Record<string, boolean>>({});
  const [visibleSolucionario, setVisibleSolucionario] = useState<Record<string, boolean>>({});
  const [focusedBlankKey, setFocusedBlankKey] = useState<string | null>(null);
  const [savedBanner, setSavedBanner] = useState<string | null>(null);

  useEffect(() => {
    setLevelFilter(initialLevelFilter);
    setSelectedLesson(null);
  }, [initialLevelFilter]);

  const isRtl = user.language === "ar";
  const t = UI_STRINGS.grammar;

  const orderedLessons = useMemo(
    () => [...GRAMMAR_LESSONS].sort((a, b) => a.unitNumber - b.unitNumber),
    []
  );

  const filteredLessons = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orderedLessons.filter((lesson) => {
      if (levelFilter !== "all" && lesson.level !== levelFilter) return false;
      if (!q) return true;
      const unitStr = String(lesson.unitNumber);
      const unitLabel = `unidad ${unitStr}`;
      const subText = tText(lesson.subtitle, user.language).toLowerCase();
      return (
        unitStr === q ||
        unitStr.includes(q) ||
        unitLabel.includes(q) ||
        lesson.title.toLowerCase().includes(q) ||
        lesson.subtitle.es.toLowerCase().includes(q) ||
        subText.includes(q)
      );
    });
  }, [orderedLessons, levelFilter, searchQuery, user.language]);

  const openLesson = (lesson: GrammarLesson, initialTab: "explain" | "practice" = "explain") => {
    setSelectedLesson(lesson);
    setActiveTab(initialTab);
    setActiveSectionFilter("all");
    setPartAnswers({});
    setOrderAnswers({});
    setCheckedSections({});
    setVisibleSolucionario({});
    setFocusedBlankKey(null);
    setSavedBanner(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const evaluateBookItem = (sec: BookExerciseSection, item: BookExerciseItem): boolean => {
    const opts = {
      strictAccents: sec.strictAccents,
      strictCase: sec.strictCase,
    };
    const variants = item.answer.split(" || ").map((v) => v.trim());

    if (sec.mode === "order") {
      const joined = (orderAnswers[`${sec.section}-${item.num}`] || []).join(" ");
      const normUser = normalizeBookValue(joined, opts);
      return variants.some((v) => normUser === normalizeBookValue(v, opts));
    }

    if (sec.mode === "classify" || sec.mode === "match") {
      const val = partAnswers[`${sec.section}-${item.num}-0`] || "";
      const normUser = normalizeBookValue(val, opts);
      return variants.some((v) => normUser === normalizeBookValue(v, opts));
    }

    if (sec.mode === "choice") {
      const matches = [...item.prompt.matchAll(/\(([^()]*\/[^()]*)\)/g)];
      const count = matches.length;
      const userParts = Array.from(
        { length: count },
        (_, idx) => partAnswers[`${sec.section}-${item.num}-${idx}`] || ""
      );
      return variants.some((variant) => {
        const expectedParts = variant.split(" | ");
        return (
          expectedParts.length === count &&
          expectedParts.every(
            (exp, idx) => normalizeBookValue(userParts[idx], opts) === normalizeBookValue(exp, opts)
          )
        );
      });
    }

    const blanks = (item.prompt.match(/___/g) || []).length;
    const userParts = Array.from(
      { length: blanks },
      (_, idx) => partAnswers[`${sec.section}-${item.num}-${idx}`] || ""
    );
    return variants.some((variant) => {
      const expectedParts = variant.split(" | ");
      return (
        expectedParts.length === blanks &&
        expectedParts.every(
          (exp, idx) => normalizeBookValue(userParts[idx], opts) === normalizeBookValue(exp, opts)
        )
      );
    });
  };

  const getSectionScore = (sec: BookExerciseSection) => {
    const gradable = sec.items.filter((it) => !it.isExample);
    const correct = gradable.filter((it) => evaluateBookItem(sec, it)).length;
    return { correct, total: gradable.length };
  };

  const handleSetPart = (secKey: string, partKey: string, value: string) => {
    setPartAnswers((prev) => ({ ...prev, [partKey]: value }));
    setCheckedSections((prev) => ({ ...prev, [secKey]: false }));
  };

  const handleToggleZeroArticle = (secKey: string, partKey: string) => {
    setPartAnswers((prev) => ({
      ...prev,
      [partKey]: prev[partKey] === "Ø" ? "" : "Ø",
    }));
    setCheckedSections((prev) => ({ ...prev, [secKey]: false }));
  };

  const handleAddOrderToken = (secKey: string, itemKey: string, token: string) => {
    setOrderAnswers((prev) => {
      const current = prev[itemKey] || [];
      return { ...prev, [itemKey]: [...current, token] };
    });
    setCheckedSections((prev) => ({ ...prev, [secKey]: false }));
  };

  const handleRemoveOrderTokenAt = (secKey: string, itemKey: string, index: number) => {
    setOrderAnswers((prev) => {
      const current = prev[itemKey] || [];
      return { ...prev, [itemKey]: current.filter((_, i) => i !== index) };
    });
    setCheckedSections((prev) => ({ ...prev, [secKey]: false }));
  };

  const handleResetOrderItem = (secKey: string, itemKey: string) => {
    setOrderAnswers((prev) => ({ ...prev, [itemKey]: [] }));
    setCheckedSections((prev) => ({ ...prev, [secKey]: false }));
  };

  const handleCheckSection = (secKey: string) => {
    setCheckedSections((prev) => ({ ...prev, [secKey]: true }));
  };

  const handleResetSection = (sec: BookExerciseSection) => {
    setPartAnswers((prev) => {
      const next = { ...prev };
      for (const key of Object.keys(next)) {
        if (key.startsWith(`${sec.section}-`)) delete next[key];
      }
      return next;
    });
    setOrderAnswers((prev) => {
      const next = { ...prev };
      for (const key of Object.keys(next)) {
        if (key.startsWith(`${sec.section}-`)) delete next[key];
      }
      return next;
    });
    setCheckedSections((prev) => ({ ...prev, [sec.section]: false }));
  };

  const handleToggleSolucionario = (secKey: string) => {
    setVisibleSolucionario((prev) => ({ ...prev, [secKey]: !prev[secKey] }));
  };

  const handleInsertWordBankTerm = (sec: BookExerciseSection, rawTerm: string) => {
    const cleanTerm = rawTerm.replace(/\s*\(x\d+\)$/i, "").trim();
    if (focusedBlankKey && focusedBlankKey.startsWith(`${sec.section}-`)) {
      handleSetPart(sec.section, focusedBlankKey, cleanTerm);
      return;
    }
    for (const item of sec.items) {
      if (item.isExample) continue;
      const blanks = (item.prompt.match(/___/g) || []).length;
      for (let i = 0; i < blanks; i++) {
        const key = `${sec.section}-${item.num}-${i}`;
        if (!partAnswers[key]?.trim()) {
          handleSetPart(sec.section, key, cleanTerm);
          setFocusedBlankKey(key);
          return;
        }
      }
    }
  };

  const handleSaveLessonScore = () => {
    if (!selectedLesson) return;
    const secs = selectedLesson.bookSections || [];
    const gradableItems = secs.flatMap((sec) =>
      sec.items
        .filter((it) => !it.isExample)
        .map((it) => ({ sec, it }))
    );

    if (gradableItems.length === 0) {
      const prevBest = user.stats.grammarScores[selectedLesson.id] ?? 0;
      const nextStats = recordActivity(user.stats, {
        xpEarned: 20,
        attempts: 1,
        correct: 1,
      });
      nextStats.grammarScores = {
        ...nextStats.grammarScores,
        [selectedLesson.id]: Math.max(prevBest, 100),
      };
      const updated = markDailyTaskBySection(
        { ...user, stats: nextStats },
        "grammar"
      );
      onUpdateUser(updated);
      setSavedBanner("100%");
      return;
    }

    const allChecked: Record<string, boolean> = {};
    for (const sec of secs) allChecked[sec.section] = true;
    setCheckedSections(allChecked);

    let correctCount = 0;
    for (const { sec, it } of gradableItems) {
      if (evaluateBookItem(sec, it)) correctCount += 1;
    }
    const total = gradableItems.length;
    const pct = Math.round((correctCount / total) * 100);
    const prevBest = user.stats.grammarScores[selectedLesson.id] ?? 0;
    const nextStats = recordActivity(user.stats, {
      xpEarned: pct >= 60 ? 35 : 15,
      attempts: total,
      correct: correctCount,
    });
    nextStats.grammarScores = {
      ...nextStats.grammarScores,
      [selectedLesson.id]: Math.max(prevBest, pct),
    };

    let updated: UserProfile = {
      ...user,
      stats: nextStats,
    };
    if (pct >= 60) {
      updated = markDailyTaskBySection(updated, "grammar");
    }
    onUpdateUser(updated);
    setSavedBanner(`${pct}% (${correctCount}/${total})`);
  };

  if (!selectedLesson) {
    return (
      <div className="space-y-6 screen-enter">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-6 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
              {tText(t.title, user.language)}
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1.5">
              {tText(t.subtitle, user.language)}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-3 self-start lg:self-end w-full lg:w-auto">
            <div className="relative flex-1 sm:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={tText(t.searchPlaceholder, user.language)}
                className="w-full ps-10 pe-3.5 py-2.5 text-xs sm:text-sm bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2563EB] shadow-sm"
              />
            </div>

            <div className="flex items-center gap-1 p-1.5 bg-slate-100 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700 rounded-2xl self-start overflow-x-auto no-scrollbar max-w-full">
              {LEVEL_FILTERS.map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setLevelFilter(lvl)}
                  className={`px-3.5 py-1.5 text-xs font-bold rounded-xl transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    levelFilter === lvl
                      ? "bg-[#2563EB] text-white shadow-sm"
                      : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  {lvl === "all" ? tText(t.allLevels, user.language) : lvl}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 font-mono-tabular font-semibold">
          <span>
            {filteredLessons.length} / {orderedLessons.length} {tText(t.unitsAvailable, user.language)}
          </span>
        </div>

        {filteredLessons.length === 0 ? (
          <div className="bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-700/80 rounded-3xl shadow-soft p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            {tText(t.noResults, user.language)}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredLessons.map((lesson) => {
              const bestScore = user.stats.grammarScores[lesson.id];
              const isUserLevel = lesson.level === user.level;
              return (
                <div
                  key={lesson.id}
                  className={`bg-white dark:bg-slate-800 border rounded-3xl shadow-soft p-5 text-start transition-all hover:border-[#2563EB] dark:hover:border-blue-500 flex flex-col justify-between gap-4 ${
                    isUserLevel
                      ? "border-[#2563EB]/60 ring-2 ring-[#2563EB]/15 dark:border-blue-500/60"
                      : "border-slate-100 dark:border-slate-700/80"
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        dir="ltr"
                        className="inline-flex items-center font-mono-tabular font-extrabold text-xs px-2.5 py-1 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-[#2563EB] dark:text-blue-300"
                      >
                        Unidad {lesson.unitNumber} - {lesson.level}
                      </span>
                      {bestScore !== undefined && (
                        <span className="text-xs font-mono-tabular font-bold text-emerald-600 dark:text-emerald-400">
                          {bestScore}%
                        </span>
                      )}
                    </div>
                    <h2 dir="ltr" className="font-display text-base sm:text-lg font-extrabold text-slate-900 dark:text-white text-start leading-snug">
                      {tText(lesson.subtitle, user.language)}
                    </h2>
                  </div>

                  <div className="pt-3 border-t border-slate-100 dark:border-slate-700/70 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => openLesson(lesson, "explain")}
                      className="px-3 py-2 rounded-xl text-xs font-bold bg-blue-50 dark:bg-blue-950/60 hover:bg-[#2563EB] text-[#2563EB] dark:text-blue-300 hover:text-white transition-colors text-center cursor-pointer"
                    >
                      {tText(t.tabExplanation, user.language)}
                    </button>
                    <button
                      type="button"
                      onClick={() => openLesson(lesson, "practice")}
                      className="px-3 py-2 rounded-xl text-xs font-bold bg-aulaviva-gradient hover:opacity-95 text-white shadow-xs transition-all text-center cursor-pointer"
                    >
                      {tText(t.tabExercises, user.language)}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  const currentIndex = orderedLessons.findIndex((l) => l.id === selectedLesson.id);
  const prevLesson = currentIndex > 0 ? orderedLessons[currentIndex - 1] : null;
  const nextLesson =
    currentIndex >= 0 && currentIndex < orderedLessons.length - 1
      ? orderedLessons[currentIndex + 1]
      : null;

  const bookSections = selectedLesson.bookSections || [];
  const visibleSections =
    activeSectionFilter === "all"
      ? bookSections
      : bookSections.filter((s) => s.section === activeSectionFilter);

  return (
    <div className="space-y-6 screen-enter">
      {/* Lesson Top Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div className="space-y-1.5">
          <button
            type="button"
            onClick={() => setSelectedLesson(null)}
            className="text-xs font-bold text-[#2563EB] dark:text-blue-400 hover:opacity-80 inline-flex items-center gap-1.5 cursor-pointer"
          >
            {isRtl ? <ArrowRight className="w-3.5 h-3.5" /> : <ArrowLeft className="w-3.5 h-3.5" />}
            <span>{tText(t.backToLessons, user.language)}</span>
          </button>
          <h1 dir="ltr" className="font-display text-2xl font-extrabold text-slate-900 dark:text-white text-start">
            <span className="font-mono-tabular text-[#2563EB] dark:text-blue-400">
              Unidad {selectedLesson.unitNumber} - {selectedLesson.level}
            </span>
          </h1>
          <p dir="ltr" className="text-base font-bold text-slate-800 dark:text-slate-100 text-start">
            {tText(selectedLesson.subtitle, user.language)}
            <span className="mx-2 text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
            <span className="text-sm font-medium text-slate-500 dark:text-slate-400">{selectedLesson.title}</span>
          </p>
        </div>

        {/* Mode Switcher */}
        <div className="flex items-center gap-1 p-1.5 bg-slate-100 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700 rounded-2xl self-start shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab("explain")}
            className={`px-4 py-2 text-xs font-bold rounded-xl transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === "explain"
                ? "bg-[#2563EB] text-white shadow-sm"
                : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            {tText(t.tabExplanation, user.language)}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("practice")}
            className={`px-4 py-2 text-xs font-bold rounded-xl transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === "practice"
                ? "bg-[#2563EB] text-white shadow-sm"
                : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            {tText(t.tabExercises, user.language)}
          </button>
        </div>
      </div>

      {activeTab === "explain" ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Explanation + Tables */}
          <div className="lg:col-span-7 space-y-5">
            {selectedLesson.explanation.map((sec, i) => (
              <section
                key={i}
                className="bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-700/80 rounded-3xl shadow-soft p-6 space-y-4"
              >
                <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
                  {tText(sec.heading, user.language)}
                </h2>
                <p className="text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-relaxed">
                  {tText(sec.body, user.language)}
                </p>
                {sec.table && (
                  <div className="overflow-x-auto border border-slate-200 dark:border-slate-700 rounded-2xl">
                    <table dir="ltr" className="w-full text-sm text-left">
                      <thead className="bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-700">
                        <tr>
                          {sec.table.headers.map((h, hi) => (
                            <th key={hi} className="px-4 py-3 text-xs font-extrabold text-slate-700 dark:text-slate-200 uppercase tracking-wide">
                              {h}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-700/70">
                        {sec.table.rows.map((row, ri) => (
                          <tr key={ri} className="hover:bg-slate-50/60 dark:hover:bg-slate-900/40 transition-colors">
                            {row.map((cell, ci) => (
                              <td
                                key={ci}
                                className={`px-4 py-2.5 text-sm ${
                                  ci === 0
                                    ? "font-bold text-[#2563EB] dark:text-blue-400"
                                    : "font-mono-tabular text-slate-800 dark:text-slate-100"
                                }`}
                              >
                                {cell}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            ))}
          </div>

          {/* Examples + CTA to Exercises */}
          <div className="lg:col-span-5 space-y-5">
            <section className="bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-700/80 rounded-3xl shadow-soft p-6 space-y-4">
              <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
                {tText(t.examplesHeading, user.language)}
              </h2>
              <div className="divide-y divide-slate-100 dark:divide-slate-700/70">
                {selectedLesson.examples.map((ex, i) => (
                  <div key={i} className="py-4 first:pt-0 last:pb-0 space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <p dir="ltr" className="text-base font-bold text-slate-900 dark:text-white">
                        {ex.spanish}
                      </p>
                      <button
                        type="button"
                        onClick={() => speakSpanish(ex.spanish)}
                        title={tText(t.listenBtn, user.language)}
                        className="px-3 py-1.5 text-xs font-bold text-[#2563EB] dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 hover:bg-blue-100 dark:hover:bg-blue-900/60 rounded-xl transition-colors inline-flex items-center gap-1 shrink-0 whitespace-nowrap cursor-pointer"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        <span>{tText(t.listenBtn, user.language)}</span>
                      </button>
                    </div>
                    <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                      {tText(ex.translation, user.language)}
                    </p>
                  </div>
                ))}
              </div>
            </section>

            <button
              type="button"
              onClick={() => setActiveTab("practice")}
              className="w-full py-3.5 px-5 bg-aulaviva-gradient hover:opacity-95 text-white text-sm font-bold rounded-2xl shadow-md shadow-blue-600/20 transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>{tText(t.startExercisesBtn, user.language)}</span>
              {isRtl ? <ArrowLeft className="w-4 h-4" /> : <ArrowRight className="w-4 h-4" />}
            </button>
          </div>
        </div>
      ) : bookSections.length === 0 ? (
        /* Reference-only unit (Unit 126: Conjugación verbal con vos) */
        <div className="max-w-3xl bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-700/80 rounded-3xl shadow-soft p-6 space-y-5">
          <div className="flex items-start gap-3">
            <BookOpen className="w-5 h-5 text-[#2563EB] dark:text-blue-400 shrink-0 mt-0.5" />
            <p className="text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-relaxed">
              {tText(t.unit126Note, user.language)}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4 pt-2">
            <button
              type="button"
              onClick={handleSaveLessonScore}
              className="px-5 py-2.5 bg-aulaviva-gradient hover:opacity-95 text-white text-sm font-bold rounded-2xl shadow-md shadow-blue-600/20 transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              {tText(t.markReviewedBtn, user.language)}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("explain")}
              className="px-4 py-2.5 bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-sm font-bold rounded-2xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {tText(t.tabExplanation, user.language)}
            </button>
            {savedBanner && (
              <span className="text-sm font-bold text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1.5 font-mono-tabular">
                <CheckCircle2 className="w-4 h-4" />
                <span>{tText(t.bestScore, user.language)}: {savedBanner}</span>
              </span>
            )}
          </div>
        </div>
      ) : (
        /* Textbook Numbered Exercise Sections */
        <div className="max-w-4xl space-y-6">
          {bookSections.length > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1 p-1.5 bg-slate-100 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700 rounded-2xl overflow-x-auto no-scrollbar max-w-full">
                <button
                  type="button"
                  onClick={() => setActiveSectionFilter("all")}
                  className={`px-3.5 py-1.5 text-xs font-bold rounded-xl transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    activeSectionFilter === "all"
                      ? "bg-[#2563EB] text-white shadow-sm"
                      : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  {tText(t.bookSections, user.language)} ({bookSections.length})
                </button>
                {bookSections.map((sec) => (
                  <button
                    key={sec.section}
                    type="button"
                    onClick={() => setActiveSectionFilter(sec.section)}
                    className={`px-3.5 py-1.5 text-xs font-mono-tabular font-bold rounded-xl transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                      activeSectionFilter === sec.section
                        ? "bg-[#2563EB] text-white shadow-sm"
                        : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    {sec.section}
                  </button>
                ))}
              </div>
            </div>
          )}

          {visibleSections.map((sec) => {
            const isChecked = !!checkedSections[sec.section];
            const showKey = !!visibleSolucionario[sec.section];
            const { correct, total } = getSectionScore(sec);

            return (
              <section
                key={sec.section}
                className="bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-700/80 rounded-3xl shadow-soft p-5 sm:p-6 space-y-5"
              >
                {/* Section Header */}
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-700/70">
                  <div className="space-y-1.5" dir="ltr">
                    <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-mono-tabular flex-wrap">
                      <span className="font-extrabold px-2 py-0.5 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-[#2563EB] dark:text-blue-300">
                        {sec.section}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {tText(t.hitsLabel, user.language)}: {isChecked ? `${correct} / ${total}` : `— / ${total}`}
                      </span>
                      {sec.allowZeroArticle && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{tText(t.zeroArticleBtn, user.language)}</span>
                        </>
                      )}
                      {sec.strictAccents && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>Tildes estrictas</span>
                        </>
                      )}
                      {sec.strictCase && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>Mayúsculas estrictas</span>
                        </>
                      )}
                    </div>
                    <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white leading-snug">
                      {sec.instruction}
                    </h2>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 flex-wrap">
                    <button
                      type="button"
                      onClick={() => handleCheckSection(sec.section)}
                      className="px-4 py-2 text-xs font-bold bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded-xl shadow-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {tText(t.checkSectionBtn, user.language)}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleSolucionario(sec.section)}
                      className="px-3.5 py-2 text-xs font-bold bg-orange-50 dark:bg-orange-950/40 hover:bg-orange-100 dark:hover:bg-orange-900/50 border border-orange-200 dark:border-orange-800/70 text-[#F97316] dark:text-orange-300 rounded-xl transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {showKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      <span>
                        {tText(showKey ? t.hideSolucionario : t.showSolucionario, user.language)}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleResetSection(sec)}
                      title={tText(t.resetSectionBtn, user.language)}
                      className="px-2.5 py-2 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-700 rounded-xl transition-colors inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Optional Context / Table / Reference Note */}
                {sec.example && (
                  <div
                    dir="ltr"
                    className="bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200/80 dark:border-blue-800/60 rounded-2xl px-4 py-3 text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed"
                  >
                    {sec.example}
                  </div>
                )}

                {/* Optional Recuadro Word Bank */}
                {sec.wordBank && sec.wordBank.length > 0 && (
                  <div className="bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-700 rounded-2xl p-4 space-y-2.5">
                    <div className="text-xs font-bold text-[#7C3AED] dark:text-violet-400">
                      {tText(t.wordBankLabel, user.language)}
                    </div>
                    <div dir="ltr" className="flex flex-wrap gap-2">
                      {sec.wordBank.map((term, wi) => (
                        <button
                          key={`${term}-${wi}`}
                          type="button"
                          onClick={() => handleInsertWordBankTerm(sec, term)}
                          className="px-3 py-1.5 text-xs sm:text-sm font-semibold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-[#2563EB] dark:hover:border-blue-400 text-slate-800 dark:text-slate-100 rounded-xl shadow-xs transition-colors cursor-pointer"
                        >
                          {term}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Section Items */}
                <div dir="ltr" className="divide-y divide-slate-100 dark:divide-slate-700/70">
                  {sec.items.map((item) => {
                    const isModel = !!item.isExample;
                    const itemCorrect = !isModel && isChecked && evaluateBookItem(sec, item);
                    const itemIncorrect = !isModel && isChecked && !itemCorrect;

                    return (
                      <div key={item.num} className="py-3.5 first:pt-0 last:pb-0 space-y-2">
                        <div className="flex items-start gap-3">
                          <span className="font-mono-tabular text-xs font-bold text-slate-400 pt-1.5 w-6 shrink-0">
                            {item.num}.
                          </span>

                          <div className="flex-1 min-w-0 space-y-2">
                            {item.sublabel && (
                              <div className="text-xs text-slate-500 dark:text-slate-400 italic">
                                {item.sublabel}
                              </div>
                            )}

                            {/* Mode: FILL */}
                            {sec.mode === "fill" && (() => {
                              const segments = item.prompt.split("___");
                              const firstVariantParts = item.answer.split(" || ")[0].split(" | ");
                              return (
                                <div className="text-sm sm:text-base text-slate-800 dark:text-slate-100 leading-loose flex flex-wrap items-center gap-y-2">
                                  {segments.map((seg, bi) => {
                                    const partKey = `${sec.section}-${item.num}-${bi}`;
                                    const val = partAnswers[partKey] || "";
                                    const expectedSample = firstVariantParts[bi] || "";
                                    const isLong = expectedSample.length > 22;

                                    return (
                                      <React.Fragment key={bi}>
                                        {seg && <span>{renderFormattedText(seg)}</span>}
                                        {bi < segments.length - 1 && (
                                          isModel ? (
                                            <span className="inline-flex items-center mx-1.5 px-2.5 py-0.5 bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 rounded-lg text-sm font-bold text-[#2563EB] dark:text-blue-300">
                                              {expectedSample}
                                            </span>
                                          ) : (
                                            <span className="inline-flex items-center gap-1 mx-1.5">
                                              <input
                                                type="text"
                                                dir="ltr"
                                                value={val}
                                                onFocus={() => setFocusedBlankKey(partKey)}
                                                onChange={(e) => handleSetPart(sec.section, partKey, e.target.value)}
                                                aria-label={`${sec.section} item ${item.num} blank ${bi + 1}`}
                                                className={`px-2.5 py-1 text-sm rounded-xl border transition-colors focus:outline-none focus:ring-2 focus:ring-[#2563EB] ${
                                                  isLong ? "w-56 sm:w-72" : "w-28 sm:w-36"
                                                } ${
                                                  itemCorrect
                                                    ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-500 text-emerald-950 dark:text-emerald-200"
                                                    : itemIncorrect
                                                    ? "bg-rose-50 dark:bg-rose-950/40 border-rose-500 text-rose-950 dark:text-rose-200"
                                                    : "bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                                                }`}
                                              />
                                              {sec.allowZeroArticle && (
                                                <button
                                                  type="button"
                                                  onClick={() => handleToggleZeroArticle(sec.section, partKey)}
                                                  title={tText(t.zeroArticleBtn, user.language)}
                                                  className={`px-2 py-1 text-xs font-mono-tabular font-bold rounded-xl border transition-colors shrink-0 cursor-pointer ${
                                                    val === "Ø"
                                                      ? "bg-[#2563EB] text-white border-[#2563EB]"
                                                      : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-[#2563EB]"
                                                  }`}
                                                >
                                                  Ø
                                                </button>
                                              )}
                                            </span>
                                          )
                                        )}
                                      </React.Fragment>
                                    );
                                  })}
                                  {isModel && (
                                    <span className="ms-2 text-xs font-bold text-[#2563EB] dark:text-blue-400 font-mono-tabular">
                                      ({tText(t.exampleLabel, user.language)})
                                    </span>
                                  )}
                                </div>
                              );
                            })()}

                            {/* Mode: CHOICE */}
                            {sec.mode === "choice" && (() => {
                              const regex = /\(([^()]*\/[^()]*)\)/g;
                              const nodes: React.ReactNode[] = [];
                              let lastIndex = 0;
                              let groupIdx = 0;
                              const firstVariantParts = item.answer.split(" || ")[0].split(" | ");

                              for (const match of item.prompt.matchAll(regex)) {
                                const mIndex = match.index ?? 0;
                                if (mIndex > lastIndex) {
                                  nodes.push(
                                    <span key={`t-${lastIndex}`}>
                                      {renderFormattedText(item.prompt.slice(lastIndex, mIndex))}
                                    </span>
                                  );
                                }
                                const currentGroup = groupIdx;
                                const opts = match[1].split("/").map((o) => o.trim());
                                const partKey = `${sec.section}-${item.num}-${currentGroup}`;
                                const chosen = isModel
                                  ? firstVariantParts[currentGroup] || ""
                                  : partAnswers[partKey] || "";

                                nodes.push(
                                  <span
                                    key={`g-${currentGroup}`}
                                    className="inline-flex items-center gap-1 mx-1.5 p-1 bg-slate-100 dark:bg-slate-900 rounded-xl align-middle"
                                  >
                                    {opts.map((opt) => {
                                      const isSelected = chosen.toLowerCase() === opt.toLowerCase();
                                      return (
                                        <button
                                          key={opt}
                                          type="button"
                                          disabled={isModel}
                                          onClick={() => handleSetPart(sec.section, partKey, opt)}
                                          className={`px-2.5 py-0.5 text-xs sm:text-sm rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                                            isModel ? "cursor-default" : "cursor-pointer"
                                          } ${
                                            isSelected
                                              ? isModel
                                                ? "bg-slate-800 dark:bg-blue-900 text-white font-bold"
                                                : itemCorrect
                                                ? "bg-emerald-600 text-white font-bold"
                                                : itemIncorrect
                                                ? "bg-rose-600 text-white font-bold"
                                                : "bg-[#2563EB] text-white font-bold"
                                              : "text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800"
                                          }`}
                                        >
                                          {opt}
                                        </button>
                                      );
                                    })}
                                  </span>
                                );
                                groupIdx += 1;
                                lastIndex = mIndex + match[0].length;
                              }
                              if (lastIndex < item.prompt.length) {
                                nodes.push(
                                  <span key={`t-${lastIndex}`}>
                                    {renderFormattedText(item.prompt.slice(lastIndex))}
                                  </span>
                                );
                              }
                              return (
                                <div className="text-sm sm:text-base text-slate-800 dark:text-slate-100 leading-loose flex flex-wrap items-center">
                                  {nodes}
                                  {isModel && (
                                    <span className="ms-2 text-xs font-bold text-[#2563EB] dark:text-blue-400 font-mono-tabular">
                                      ({tText(t.exampleLabel, user.language)})
                                    </span>
                                  )}
                                </div>
                              );
                            })()}

                            {/* Mode: CLASSIFY */}
                            {sec.mode === "classify" && sec.categories && (() => {
                              const partKey = `${sec.section}-${item.num}-0`;
                              const chosen = isModel ? item.answer : partAnswers[partKey] || "";
                              return (
                                <div className="flex flex-wrap items-center justify-between gap-3">
                                  <span className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white">
                                    {item.prompt}
                                    {isModel && (
                                      <span className="ms-2 text-xs font-bold text-[#2563EB] dark:text-blue-400 font-mono-tabular">
                                        ({tText(t.exampleLabel, user.language)})
                                      </span>
                                    )}
                                  </span>
                                  <div className="flex items-center gap-1.5">
                                    {sec.categories.map((cat) => {
                                      const active = chosen === cat;
                                      return (
                                        <button
                                          key={cat}
                                          type="button"
                                          disabled={isModel}
                                          onClick={() => handleSetPart(sec.section, partKey, cat)}
                                          className={`px-3 py-1.5 text-xs font-mono-tabular font-bold rounded-xl border transition-colors whitespace-nowrap shrink-0 ${
                                            isModel ? "cursor-default" : "cursor-pointer"
                                          } ${
                                            active
                                              ? isModel
                                                ? "bg-slate-800 dark:bg-blue-900 text-white border-slate-800 dark:border-blue-700"
                                                : itemCorrect
                                                ? "bg-emerald-600 text-white border-emerald-600"
                                                : itemIncorrect
                                                ? "bg-rose-600 text-white border-rose-600"
                                                : "bg-[#2563EB] text-white border-[#2563EB]"
                                              : "bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-[#2563EB]"
                                          }`}
                                        >
                                          {cat}
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>
                              );
                            })()}

                            {/* Mode: ORDER */}
                            {sec.mode === "order" && (() => {
                              const tokens = item.prompt.split(" / ").map((tk) => tk.trim()).filter(Boolean);
                              const itemKey = `${sec.section}-${item.num}`;
                              const selected = orderAnswers[itemKey] || [];
                              return (
                                <div className="space-y-2">
                                  {isModel ? (
                                    <div className="text-sm sm:text-base text-slate-800 dark:text-slate-100">
                                      <span className="text-slate-400 me-2">{item.prompt} →</span>
                                      <span className="font-bold text-[#2563EB] dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 px-2.5 py-0.5 rounded-lg">
                                        {item.answer}
                                      </span>
                                      <span className="ms-2 text-xs font-bold text-[#2563EB] dark:text-blue-400 font-mono-tabular">
                                        ({tText(t.exampleLabel, user.language)})
                                      </span>
                                    </div>
                                  ) : (
                                    <>
                                      <div
                                        className={`min-h-[42px] px-3 py-1.5 rounded-2xl border flex flex-wrap gap-1.5 items-center ${
                                          itemCorrect
                                            ? "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-400"
                                            : itemIncorrect
                                            ? "bg-rose-50 dark:bg-rose-950/30 border-rose-400"
                                            : "bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700"
                                        }`}
                                      >
                                        {selected.length === 0 ? (
                                          <span className="text-xs text-slate-400">...</span>
                                        ) : (
                                          selected.map((tk, idx) => (
                                            <button
                                              key={`${tk}-${idx}`}
                                              type="button"
                                              onClick={() => handleRemoveOrderTokenAt(sec.section, itemKey, idx)}
                                              className="px-2.5 py-0.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-rose-400 rounded-lg text-sm font-semibold text-slate-900 dark:text-white cursor-pointer"
                                            >
                                              {tk}
                                            </button>
                                          ))
                                        )}
                                      </div>
                                      <div className="flex flex-wrap gap-1.5 items-center">
                                        {tokens.map((tk, ti) => {
                                          const usedCount = selected.filter((s) => s === tk).length;
                                          const totalCount = tokens.filter((t0) => t0 === tk).length;
                                          const disabled = usedCount >= totalCount;
                                          return (
                                            <button
                                              key={`${tk}-${ti}`}
                                              type="button"
                                              disabled={disabled}
                                              onClick={() => handleAddOrderToken(sec.section, itemKey, tk)}
                                              className={`px-2.5 py-1 text-xs sm:text-sm rounded-xl border transition-colors ${
                                                disabled
                                                  ? "bg-slate-100 dark:bg-slate-900 text-slate-400 border-transparent cursor-not-allowed"
                                                  : "bg-white dark:bg-slate-800 text-slate-800 dark:text-white border-slate-200 dark:border-slate-700 hover:border-[#2563EB] dark:hover:border-blue-400 cursor-pointer"
                                              }`}
                                            >
                                              {tk}
                                            </button>
                                          );
                                        })}
                                        {selected.length > 0 && (
                                          <button
                                            type="button"
                                            onClick={() => handleResetOrderItem(sec.section, itemKey)}
                                            className="px-2 py-1 text-xs text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white inline-flex items-center gap-1 cursor-pointer"
                                          >
                                            <RotateCcw className="w-3 h-3" />
                                            <span>{tText(t.resetOrder, user.language)}</span>
                                          </button>
                                        )}
                                      </div>
                                    </>
                                  )}
                                </div>
                              );
                            })()}

                            {/* Mode: MATCH */}
                            {sec.mode === "match" && sec.matchChoices && (() => {
                              const partKey = `${sec.section}-${item.num}-0`;
                              const chosen = isModel ? item.answer : partAnswers[partKey] || "";
                              return (
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                                  <span className="text-sm sm:text-base text-slate-800 dark:text-slate-100">
                                    {item.prompt}
                                    {isModel && (
                                      <span className="ms-2 text-xs font-bold text-[#2563EB] dark:text-blue-400 font-mono-tabular">
                                        ({tText(t.exampleLabel, user.language)})
                                      </span>
                                    )}
                                  </span>
                                  {isModel ? (
                                    <span className="px-3 py-1 bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 rounded-xl text-sm font-bold text-[#2563EB] dark:text-blue-300 shrink-0">
                                      {chosen}
                                    </span>
                                  ) : (
                                    <select
                                      dir="ltr"
                                      value={chosen}
                                      onChange={(e) => handleSetPart(sec.section, partKey, e.target.value)}
                                      className={`px-3 py-2 text-sm rounded-xl border focus:outline-none focus:ring-2 focus:ring-[#2563EB] sm:w-72 shrink-0 ${
                                        itemCorrect
                                          ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-500 text-emerald-950 dark:text-emerald-200"
                                          : itemIncorrect
                                          ? "bg-rose-50 dark:bg-rose-950/40 border-rose-500 text-rose-950 dark:text-rose-200"
                                          : "bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                                      }`}
                                    >
                                      <option value="">{tText(t.selectMatchPlaceholder, user.language)}</option>
                                      {sec.matchChoices.map((ch) => (
                                        <option key={ch} value={ch}>
                                          {ch}
                                        </option>
                                      ))}
                                    </select>
                                  )}
                                </div>
                              );
                            })()}

                            {/* Feedback & Solucionario */}
                            {(itemCorrect || itemIncorrect || showKey) && !isModel && (
                              <div className="flex flex-wrap items-center gap-2 text-xs pt-0.5">
                                {itemCorrect && (
                                  <span className="inline-flex items-center gap-1 font-bold text-emerald-700 dark:text-emerald-400">
                                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                    <span>{tText(t.correctMsg, user.language)}</span>
                                  </span>
                                )}
                                {itemIncorrect && (
                                  <span className="inline-flex items-center gap-1.5 font-bold text-rose-700 dark:text-rose-300 flex-wrap">
                                    <XCircle className="w-3.5 h-3.5 shrink-0" />
                                    <span>{tText(t.incorrectMsg, user.language)}</span>
                                    <span className="font-mono-tabular text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-slate-900 px-2.5 py-0.5 rounded-lg border border-slate-200 dark:border-slate-700">
                                      {formatSolucionario(item.answer)}
                                    </span>
                                  </span>
                                )}
                                {showKey && !itemIncorrect && (
                                  <span className="font-mono-tabular text-[#F97316] dark:text-orange-300 bg-orange-50 dark:bg-orange-950/40 border border-orange-200 dark:border-orange-800/70 px-2.5 py-0.5 rounded-lg">
                                    {formatSolucionario(item.answer)}
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}

          {/* Save Unit Score Footer */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2">
            <button
              type="button"
              onClick={handleSaveLessonScore}
              className="px-6 py-3.5 bg-aulaviva-gradient hover:opacity-95 text-white text-sm font-bold rounded-2xl shadow-md shadow-blue-600/20 transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              {tText(t.saveLessonScore, user.language)}
            </button>

            {savedBanner && (
              <div className="text-sm font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-2 font-mono-tabular">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>
                  {tText(t.bestScore, user.language)}: {savedBanner}
                </span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Sequential Unit Navigation (Previous / Next) */}
      <div className="pt-6 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
        {prevLesson ? (
          <button
            type="button"
            onClick={() => openLesson(prevLesson)}
            className="px-4 py-3 bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-700/80 hover:border-[#2563EB] dark:hover:border-blue-500 rounded-2xl shadow-soft text-start transition-all flex items-center gap-2.5 cursor-pointer max-w-[48%]"
          >
            {isRtl ? (
              <ArrowRight className="w-4 h-4 text-[#2563EB] dark:text-blue-400 shrink-0" />
            ) : (
              <ArrowLeft className="w-4 h-4 text-[#2563EB] dark:text-blue-400 shrink-0" />
            )}
            <div className="min-w-0">
              <div className="text-[11px] font-mono-tabular font-semibold text-slate-500 dark:text-slate-400">
                {tText(t.prevUnit, user.language)} · {prevLesson.unitNumber}
              </div>
              <div dir="ltr" className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                {prevLesson.title}
              </div>
            </div>
          </button>
        ) : (
          <div />
        )}

        {nextLesson ? (
          <button
            type="button"
            onClick={() => openLesson(nextLesson)}
            className="px-4 py-3 bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-700/80 hover:border-[#2563EB] dark:hover:border-blue-500 rounded-2xl shadow-soft text-end transition-all flex items-center gap-2.5 cursor-pointer max-w-[48%]"
          >
            <div className="min-w-0">
              <div className="text-[11px] font-mono-tabular font-semibold text-slate-500 dark:text-slate-400">
                {tText(t.nextUnit, user.language)} · {nextLesson.unitNumber}
              </div>
              <div dir="ltr" className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                {nextLesson.title}
              </div>
            </div>
            {isRtl ? (
              <ArrowLeft className="w-4 h-4 text-[#2563EB] dark:text-blue-400 shrink-0" />
            ) : (
              <ArrowRight className="w-4 h-4 text-[#2563EB] dark:text-blue-400 shrink-0" />
            )}
          </button>
        ) : (
          <div />
        )}
      </div>
    </div>
  );
};
