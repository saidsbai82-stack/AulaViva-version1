import React, { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckSquare,
  ChevronRight,
  FileText,
  Flame,
  Headphones,
  PenTool,
  Play,
  Plus,
  Sparkles,
  Square,
  Trash2,
  Video,
  Zap,
} from "lucide-react";
import { GRAMMAR_LESSONS, LISTENING_EXERCISES, PRODUCTION_TASKS, READING_EXERCISES } from "../data/curriculum";
import { CEFR_LEVELS, UI_STRINGS, tText } from "../i18n";
import { getLast7DateKeys } from "../storage";
import type { CefrLevel, DailyTask, NavSection, UserProfile } from "../types";

interface DashboardViewProps {
  user: UserProfile;
  onUpdateUser: (updated: UserProfile) => void;
  onNavigate: (section: NavSection) => void;
  onSelectGrammarLevel: (level: CefrLevel | "all") => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  user,
  onUpdateUser,
  onNavigate,
  onSelectGrammarLevel,
}) => {
  const [newTaskText, setNewTaskText] = useState("");
  const isRtl = user.language === "ar";
  const t = UI_STRINGS.dashboard;

  const grammarCompleted = Object.keys(user.stats.grammarScores).length;
  const readingCompleted = Object.keys(user.stats.readingScores).length;
  const listeningCompleted = Object.keys(user.stats.listeningScores).length;
  const productionCompleted = new Set(user.stats.productionSubmissions.map((s) => s.taskId)).size;
  const videosCompleted = user.stats.videoAnalyses.length;

  const grammarPct = Math.min(100, Math.round((grammarCompleted / GRAMMAR_LESSONS.length) * 100));
  const readingPct = Math.min(100, Math.round((readingCompleted / READING_EXERCISES.length) * 100));
  const listeningPct = Math.min(100, Math.round((listeningCompleted / LISTENING_EXERCISES.length) * 100));
  const productionPct = Math.min(100, Math.round((productionCompleted / PRODUCTION_TASKS.length) * 100));
  const videosPct = Math.min(100, Math.round((videosCompleted / 3) * 100));

  const overallMastery = Math.round(
    (grammarPct + readingPct + listeningPct + productionPct + videosPct) / 5
  );
  const accuracy =
    user.stats.totalAttempts > 0
      ? Math.round((user.stats.totalCorrect / user.stats.totalAttempts) * 100)
      : 0;

  const completedTasksCount = user.dailyTasks.filter((dt) => dt.completed).length;
  const dailyGoalPct =
    user.dailyTasks.length > 0
      ? Math.round((completedTasksCount / user.dailyTasks.length) * 100)
      : 0;

  const currentLevelInfo = CEFR_LEVELS.find((l) => l.code === user.level) || CEFR_LEVELS[0];

  const nextUnit =
    GRAMMAR_LESSONS.find((l) => user.stats.grammarScores[l.id] === undefined && l.level === user.level) ||
    GRAMMAR_LESSONS.find((l) => user.stats.grammarScores[l.id] === undefined) ||
    GRAMMAR_LESSONS[0];

  const toggleTask = (taskId: string) => {
    let xpDelta = 0;
    const nextTasks = user.dailyTasks.map((task) => {
      if (task.id !== taskId) return task;
      const nextDone = !task.completed;
      xpDelta = nextDone ? task.xp : -task.xp;
      return { ...task, completed: nextDone };
    });
    onUpdateUser({
      ...user,
      dailyTasks: nextTasks,
      stats: {
        ...user.stats,
        xp: Math.max(0, user.stats.xp + xpDelta),
      },
    });
  };

  const addCustomTask = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newTaskText.trim();
    if (!trimmed) return;
    const task: DailyTask = {
      id: `custom_${Date.now()}`,
      title: trimmed,
      targetSection: "grammar",
      completed: false,
      xp: 20,
      isCustom: true,
    };
    onUpdateUser({
      ...user,
      dailyTasks: [...user.dailyTasks, task],
    });
    setNewTaskText("");
  };

  const removeCustomTask = (taskId: string) => {
    onUpdateUser({
      ...user,
      dailyTasks: user.dailyTasks.filter((dt) => dt.id !== taskId),
    });
  };

  const last7Keys = getLast7DateKeys();
  const maxDayCount = Math.max(
    4,
    ...last7Keys.map((k) => user.stats.weeklyActivity?.[k] || 0)
  );

  const skillCards: {
    section: NavSection;
    title: string;
    countText?: string;
    pct: number;
    icon: React.FC<{ className?: string }>;
    badgeClass: string;
    barClass: string;
  }[] = [
    {
      section: "listening",
      title: tText(UI_STRINGS.nav.listening, user.language),
      pct: listeningPct,
      icon: Headphones,
      badgeClass: "bg-blue-50 dark:bg-blue-950/60 text-[#2563EB] dark:text-blue-400",
      barClass: "bg-[#2563EB]",
    },
    {
      section: "reading",
      title: tText(UI_STRINGS.nav.reading, user.language),
      pct: readingPct,
      icon: FileText,
      badgeClass: "bg-violet-50 dark:bg-violet-950/60 text-[#7C3AED] dark:text-violet-400",
      barClass: "bg-[#7C3AED]",
    },
    {
      section: "grammar",
      title: tText(UI_STRINGS.nav.grammar, user.language),
      countText: `${grammarCompleted}/${GRAMMAR_LESSONS.length}`,
      pct: grammarPct,
      icon: Sparkles,
      badgeClass: "bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400",
      barClass: "bg-indigo-600",
    },
    {
      section: "production",
      title: tText(UI_STRINGS.nav.production, user.language),
      pct: productionPct,
      icon: PenTool,
      badgeClass: "bg-orange-50 dark:bg-orange-950/60 text-orange-600 dark:text-orange-400",
      barClass: "bg-orange-500",
    },
    {
      section: "videos",
      title: tText(UI_STRINGS.nav.videos, user.language),
      countText: `${videosCompleted}`,
      pct: videosPct,
      icon: Video,
      badgeClass: "bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400",
      barClass: "bg-rose-500",
    },
  ];

  return (
    <div className="space-y-6 screen-enter">
      {/* Greeting & Streak Flame Badge */}
      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="text-xs font-bold text-[#7C3AED] dark:text-violet-400">
            {user.level} · {tText(currentLevelInfo.title, user.language)} · {user.dailyTasksDate}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white leading-tight mt-0.5 text-balance">
            {tText(t.welcome, user.language)}, {user.name}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-2xl">
            {tText(t.subtitle, user.language)}
          </p>
        </div>

        <div className="shrink-0 flex items-center gap-2 px-3.5 py-2.5 rounded-2xl bg-orange-50 dark:bg-orange-950/60 border border-orange-200/80 dark:border-orange-800/60 shadow-2xs">
          <Flame className="w-5 h-5 text-orange-500 fill-orange-500" />
          <div className="text-start">
            <span className="font-display font-extrabold text-base text-orange-600 dark:text-orange-400 font-mono-tabular">
              {user.stats.streakDays}
            </span>
            <span className="block text-[10px] font-semibold text-orange-600/80 dark:text-orange-400/80">
              {tText(t.daysUnit, user.language)}
            </span>
          </div>
        </div>
      </div>

      {/* Summary Card: Daily Goal Ring, Stats & 7-Day Weekly Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 p-5 sm:p-6 rounded-3xl bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-700/80 shadow-soft space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              {/* Circular SVG Daily Progress Ring */}
              <div className="relative w-16 h-16 flex items-center justify-center shrink-0">
                <svg className="w-16 h-16 -rotate-90" viewBox="0 0 36 36">
                  <path
                    className="text-slate-100 dark:text-slate-700"
                    strokeWidth="3.5"
                    stroke="currentColor"
                    fill="none"
                    d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                  />
                  <path
                    className="text-orange-500 transition-all duration-700"
                    strokeDasharray={`${dailyGoalPct}, 100`}
                    strokeWidth="3.5"
                    strokeLinecap="round"
                    stroke="currentColor"
                    fill="none"
                    d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                  />
                </svg>
                <span className="absolute font-display font-extrabold text-xs text-slate-900 dark:text-white font-mono-tabular">
                  {dailyGoalPct}%
                </span>
              </div>

              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  {tText(t.dailyTasksTitle, user.language)}
                </span>
                <p className="font-display font-extrabold text-lg text-slate-900 dark:text-white font-mono-tabular">
                  {completedTasksCount}/{user.dailyTasks.length} {tText(t.completedLabel, user.language)}
                </p>
                <p className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold">
                  {tText(t.overallMastery, user.language)}: {overallMastery}% · {tText(t.accuracyRate, user.language)}: {accuracy}%
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onSelectGrammarLevel(user.level)}
              className="px-4 py-2.5 rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-[#2563EB] dark:text-blue-300 text-start hover:bg-blue-100/80 transition cursor-pointer"
            >
              <span className="block text-[10px] font-bold uppercase tracking-wider opacity-80">
                {tText(t.totalXp, user.language)}
              </span>
              <span className="font-display font-extrabold text-base font-mono-tabular">
                {user.level} · {user.stats.xp} XP
              </span>
            </button>
          </div>

          {/* 7-Day Activity Bar Chart */}
          <div className="pt-4 border-t border-slate-100 dark:border-slate-700/70">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-3">
              <span className="font-bold text-slate-700 dark:text-slate-200">
                {tText(t.weeklyActivity, user.language)}
              </span>
              <span className="text-[#7C3AED] dark:text-violet-400 font-bold font-mono-tabular">
                {user.stats.totalAttempts} {tText(t.exercisesUnit, user.language)}
              </span>
            </div>

            <div className="grid grid-cols-7 gap-2 items-end h-20">
              {last7Keys.map((dateKey, i) => {
                const count = user.stats.weeklyActivity?.[dateKey] || 0;
                const hPct = Math.max(16, Math.round((count / maxDayCount) * 100));
                const isToday = i === last7Keys.length - 1;
                const shortLabel = dateKey.slice(5);
                return (
                  <div key={dateKey} className="flex flex-col items-center gap-1 h-full justify-end">
                    <span className="text-[10px] font-mono-tabular text-slate-400">{count}</span>
                    <div className="w-full max-w-[26px] rounded-t-lg overflow-hidden h-12 flex items-end bg-slate-100 dark:bg-slate-700/50">
                      <div
                        className={`w-full rounded-t-lg transition-all duration-500 ${
                          isToday
                            ? "bg-orange-500"
                            : count > 0
                            ? "bg-blue-500/85 dark:bg-violet-500/85"
                            : "bg-slate-200 dark:bg-slate-700"
                        }`}
                        style={{ height: `${hPct}%` }}
                      />
                    </div>
                    <span
                      className={`text-[10px] font-bold font-mono-tabular ${
                        isToday ? "text-orange-500" : "text-slate-400"
                      }`}
                    >
                      {shortLabel}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Hero Column: Continue Gradient Card + Recommended Tip */}
        <div className="lg:col-span-5 flex flex-col justify-between gap-4">
          <button
            type="button"
            onClick={() => onSelectGrammarLevel(user.level)}
            className="w-full flex-1 p-6 rounded-3xl bg-aulaviva-gradient text-white shadow-lg shadow-blue-600/20 flex items-center justify-between gap-4 hover:opacity-95 active:scale-[0.99] transition text-start cursor-pointer"
          >
            <div className="space-y-2 min-w-0">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/20 text-xs font-bold">
                <Play className="w-3 h-3 fill-white" />
                {tText(t.continueLesson, user.language)}
              </span>
              <h2 dir="ltr" className="font-display font-extrabold text-lg sm:text-xl leading-snug text-white">
                {nextUnit.title}
              </h2>
              <p dir="ltr" className="text-xs text-blue-100 font-mono-tabular">
                {nextUnit.level} · Unidad {nextUnit.unitNumber} · {nextUnit.durationMin} min
              </p>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-orange-500 flex items-center justify-center shrink-0 shadow-md">
              <BookOpen className="w-6 h-6 text-white" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate("listening")}
            className="w-full p-4 rounded-2xl bg-amber-50/90 dark:bg-slate-800/90 border border-amber-200/80 dark:border-slate-700 flex items-center justify-between gap-3 hover:border-orange-400 transition text-start cursor-pointer"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-2xl bg-orange-500/15 text-orange-600 dark:text-orange-400 flex items-center justify-center shrink-0">
                <Zap className="w-5 h-5" />
              </div>
              <p className="text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 leading-relaxed">
                {tText(t.bannerTip, user.language)}
              </p>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
          </button>
        </div>
      </div>

      {/* 5 Interactive Learning Areas */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display font-extrabold text-base sm:text-lg text-slate-900 dark:text-white">
            {tText(t.skillBreakdown, user.language)}
          </h2>
          <button
            type="button"
            onClick={() => onNavigate("grammar")}
            className="text-xs font-bold text-[#2563EB] dark:text-violet-400 hover:underline cursor-pointer"
          >
            {tText(t.goToModule, user.language)}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {skillCards.map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.section}
                type="button"
                onClick={() => onNavigate(card.section)}
                className="p-4 rounded-2xl bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-700/80 shadow-2xs hover:shadow-md hover:border-blue-300 dark:hover:border-violet-600 transition text-start flex flex-col justify-between gap-3 group cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <div
                    className={`w-10 h-10 rounded-2xl ${card.badgeClass} flex items-center justify-center shrink-0 group-hover:scale-105 transition`}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  <span className="text-xs font-mono-tabular font-bold text-slate-500 dark:text-slate-400">
                    {card.pct}%
                  </span>
                </div>

                <div>
                  <h3 className="font-display font-bold text-sm text-slate-900 dark:text-white leading-snug">
                    {card.title}
                  </h3>
                  {card.countText && (
                    <p className="text-[11px] font-mono-tabular text-slate-400 mt-0.5">
                      {card.countText}
                    </p>
                  )}
                </div>

                <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-700 overflow-hidden">
                  <div
                    className={`h-full ${card.barClass} rounded-full transition-all duration-500`}
                    style={{ width: `${card.pct}%` }}
                  />
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Main Split: Daily Tasks Checklist + CEFR Level Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-6 bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-700/80 rounded-3xl shadow-soft p-6 space-y-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
                {tText(t.dailyTasksTitle, user.language)}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {tText(t.dailyTasksSub, user.language)}
              </p>
            </div>
            <span className="px-3 py-1 rounded-full bg-blue-50 dark:bg-blue-950/60 text-xs font-mono-tabular font-bold text-[#2563EB] dark:text-blue-400 whitespace-nowrap shrink-0">
              {completedTasksCount}/{user.dailyTasks.length} {tText(t.completedLabel, user.language)}
            </span>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-700/70 border-t border-b border-slate-100 dark:border-slate-700/70">
            {user.dailyTasks.map((task) => (
              <div key={task.id} className="py-3.5 flex items-center justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => toggleTask(task.id)}
                    aria-label={tText(task.title, user.language)}
                    className="mt-0.5 text-slate-400 hover:text-[#2563EB] dark:hover:text-violet-400 transition-colors shrink-0 cursor-pointer"
                  >
                    {task.completed ? (
                      <CheckSquare className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <Square className="w-5 h-5" />
                    )}
                  </button>
                  <div className="min-w-0">
                    <p
                      className={`text-sm leading-snug ${
                        task.completed
                          ? "line-through text-slate-400"
                          : "text-slate-900 dark:text-white font-semibold"
                      }`}
                    >
                      {tText(task.title, user.language)}
                    </p>
                    <p className="text-xs text-orange-500 mt-0.5 font-mono-tabular font-bold">
                      +{task.xp} XP
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {task.isCustom ? (
                    <button
                      type="button"
                      onClick={() => removeCustomTask(task.id)}
                      aria-label="Delete task"
                      className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onNavigate(task.targetSection)}
                      className="px-3 py-1.5 text-xs font-bold text-[#2563EB] dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/60 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
                    >
                      {tText(t.goToModule, user.language)}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <form onSubmit={addCustomTask} className="flex gap-2">
            <input
              type="text"
              value={newTaskText}
              onChange={(e) => setNewTaskText(e.target.value)}
              placeholder={tText(t.addTaskPlaceholder, user.language)}
              className="flex-1 px-4 py-2.5 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
            />
            <button
              type="submit"
              className="px-4 py-2.5 bg-aulaviva-gradient hover:opacity-95 text-white text-xs font-bold rounded-2xl shadow-md shadow-blue-600/20 transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{tText(t.addTaskBtn, user.language)}</span>
            </button>
          </form>
        </section>

        {/* CEFR Levels Explorer Card */}
        <section className="lg:col-span-6 bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-700/80 rounded-3xl shadow-soft p-6 space-y-5">
          <div className="space-y-1">
            <span className="text-xs font-bold text-[#7C3AED] dark:text-violet-400 uppercase tracking-wider">
              {tText(t.chooseLevelKicker, user.language)}
            </span>
            <h2 dir="ltr" className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
              {tText(t.chooseLevelHeadline, user.language)}
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              {tText(t.chooseLevelSub, user.language)}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {CEFR_LEVELS.map((lvl) => {
              const count = GRAMMAR_LESSONS.filter((u) => u.level === lvl.code).length;
              const isCurrent = lvl.code === user.level;
              return (
                <button
                  key={lvl.code}
                  type="button"
                  onClick={() => onSelectGrammarLevel(lvl.code)}
                  className={`p-4 rounded-2xl border text-start transition-all flex items-center justify-between gap-3 cursor-pointer ${
                    isCurrent
                      ? "bg-aulaviva-gradient border-transparent text-white shadow-lg shadow-blue-600/20"
                      : "bg-slate-50 dark:bg-slate-900/80 border-slate-200/80 dark:border-slate-700 text-slate-900 dark:text-white hover:border-[#2563EB]"
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-11 h-11 rounded-2xl font-mono-tabular text-base font-extrabold flex items-center justify-center shrink-0 ${
                        isCurrent
                          ? "bg-white/20 text-white"
                          : "bg-blue-100/80 dark:bg-blue-950/70 text-[#2563EB] dark:text-blue-300"
                      }`}
                    >
                      {lvl.code}
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-bold truncate">{tText(lvl.title, user.language)}</div>
                      <div
                        className={`text-xs font-mono-tabular ${
                          isCurrent ? "text-blue-100" : "text-slate-500 dark:text-slate-400"
                        }`}
                      >
                        {count} {tText(UI_STRINGS.grammar.unitsAvailable, user.language)}
                      </div>
                    </div>
                  </div>
                  {isRtl ? (
                    <ArrowLeft className={`w-4 h-4 shrink-0 ${isCurrent ? "text-orange-300" : "text-slate-400"}`} />
                  ) : (
                    <ArrowRight className={`w-4 h-4 shrink-0 ${isCurrent ? "text-orange-300" : "text-slate-400"}`} />
                  )}
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};
