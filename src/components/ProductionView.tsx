import React, { useState } from "react";
import { CheckCircle2, Loader2, Send, Volume2 } from "lucide-react";
import { PRODUCTION_TASKS } from "../data/curriculum";
import { UI_STRINGS, tText } from "../i18n";
import { addProductionSubmission } from "../storage";
import type { ProductionEvaluation, ProductionTask, UserProfile } from "../types";
import { speakSpanish } from "../utils/speech";

interface ProductionViewProps {
  user: UserProfile;
  onUpdateUser: (updated: UserProfile) => void;
}

export const ProductionView: React.FC<ProductionViewProps> = ({ user, onUpdateUser }) => {
  const [filter, setFilter] = useState<"all" | "production" | "mediation">("all");
  const [levelFilter, setLevelFilter] = useState<"all" | "A1" | "A2" | "B1" | "B2">("all");
  const [selectedTask, setSelectedTask] = useState<ProductionTask>(PRODUCTION_TASKS[0]);
  const [responseText, setResponseText] = useState("");
  const [evaluating, setEvaluating] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [latestEvaluation, setLatestEvaluation] = useState<ProductionEvaluation | null>(null);

  const t = UI_STRINGS.production;

  const filteredTasks = PRODUCTION_TASKS.filter((task) => {
    const matchesType = filter === "all" || task.type === filter;
    const matchesLevel = levelFilter === "all" || task.level === levelFilter;
    return matchesType && matchesLevel;
  });

  const activeTask =
    filteredTasks.find((task) => task.id === selectedTask.id) ||
    filteredTasks[0] ||
    PRODUCTION_TASKS[0];

  const wordCount = responseText
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;

  const handleSelectTask = (task: ProductionTask) => {
    setSelectedTask(task);
    setResponseText("");
    setLatestEvaluation(null);
    setErrorMsg("");
  };

  const handleSelectLevelFilter = (nextLevel: "all" | "A1" | "A2" | "B1" | "B2") => {
    setLevelFilter(nextLevel);
    const nextList = PRODUCTION_TASKS.filter((task) => {
      const matchesType = filter === "all" || task.type === filter;
      const matchesLevel = nextLevel === "all" || task.level === nextLevel;
      return matchesType && matchesLevel;
    });
    if (nextList.length > 0 && !nextList.some((task) => task.id === selectedTask.id)) {
      handleSelectTask(nextList[0]);
    }
  };

  const handleSelectTypeFilter = (nextType: "all" | "production" | "mediation") => {
    setFilter(nextType);
    const nextList = PRODUCTION_TASKS.filter((task) => {
      const matchesType = nextType === "all" || task.type === nextType;
      const matchesLevel = levelFilter === "all" || task.level === levelFilter;
      return matchesType && matchesLevel;
    });
    if (nextList.length > 0 && !nextList.some((task) => task.id === selectedTask.id)) {
      handleSelectTask(nextList[0]);
    }
  };

  const insertConnector = (connector: string) => {
    setResponseText((prev) => {
      const trimmed = prev.trimEnd();
      if (!trimmed) return `${connector} `;
      return `${trimmed} ${connector} `;
    });
  };

  const handleEvaluate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (responseText.trim().length < 15) {
      setErrorMsg("Escribe al menos unas frases en español antes de enviar.");
      return;
    }

    setEvaluating(true);
    setErrorMsg("");
    try {
      const res = await fetch("/api/gemini/evaluate-production", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          taskTitle: activeTask.title,
          taskType: activeTask.type,
          promptText: tText(activeTask.instructions, user.language),
          sourceText: activeTask.sourceText,
          userResponse: responseText,
          uiLanguage: user.language,
          userLevel: activeTask.level,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Evaluation request failed.");

      const evaluation: ProductionEvaluation = {
        score: Number(data.score) || 0,
        estimatedCefr: data.estimatedCefr || activeTask.level,
        strengths: Array.isArray(data.strengths) ? data.strengths : [],
        improvements: Array.isArray(data.improvements) ? data.improvements : [],
        correctedText: data.correctedText || "",
        detailedFeedback: data.detailedFeedback || "",
      };

      setLatestEvaluation(evaluation);
      const updatedUser = addProductionSubmission(user, {
        id: `sub_${Date.now()}`,
        taskId: activeTask.id,
        taskTitle: activeTask.title,
        taskType: activeTask.type,
        response: responseText,
        evaluation,
        submittedAt: new Date().toISOString(),
      });
      onUpdateUser(updatedUser);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Evaluation failed.");
    } finally {
      setEvaluating(false);
    }
  };

  return (
    <div className="space-y-6 screen-enter">
      {/* Header + Type Filter */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-slate-200/80 dark:border-slate-800">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
            {tText(t.title, user.language)}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">{tText(t.subtitle, user.language)}</p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-2xl self-start">
          {(["all", "production", "mediation"] as const).map((tab) => {
            const label =
              tab === "all"
                ? tText(t.tabAll, user.language)
                : tab === "production"
                ? tText(t.tabProduction, user.language)
                : tText(t.tabMediation, user.language);
            return (
              <button
                key={tab}
                type="button"
                onClick={() => handleSelectTypeFilter(tab)}
                className={`px-3.5 py-1.5 text-xs font-bold rounded-xl transition-all whitespace-nowrap cursor-pointer ${
                  filter === tab
                    ? "bg-white dark:bg-slate-700 text-orange-600 dark:text-orange-400 shadow-xs"
                    : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Level Filter */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { id: "all" as const, label: tText(UI_STRINGS.grammar.allLevels, user.language) },
            { id: "A1" as const, label: "A1" },
            { id: "A2" as const, label: "A2" },
            { id: "B1" as const, label: "B1" },
            { id: "B2" as const, label: "B2" },
          ] as const
        ).map((tab) => {
          const active = levelFilter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleSelectLevelFilter(tab.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                active
                  ? "bg-orange-500 text-white shadow-xs"
                  : "bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:border-orange-400"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Task Selector (Horizontal Scroll Strip) */}
      <div className="flex items-stretch gap-3 overflow-x-auto pb-2 no-scrollbar">
        {filteredTasks.map((task) => {
          const active = task.id === activeTask.id;
          return (
            <button
              key={task.id}
              type="button"
              onClick={() => handleSelectTask(task)}
              className={`min-w-[230px] max-w-[270px] p-4 rounded-2xl border text-start transition-all shrink-0 cursor-pointer ${
                active
                  ? "bg-orange-50/90 dark:bg-orange-950/40 border-orange-500 ring-1 ring-orange-400/50 shadow-soft"
                  : "bg-white dark:bg-slate-800 border-slate-100 dark:border-slate-700/80 hover:border-orange-400"
              }`}
            >
              <div className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
                {task.level} ·{" "}
                {task.type === "mediation"
                  ? tText(t.tabMediation, user.language)
                  : tText(t.tabProduction, user.language)}
              </div>
              <div className="text-sm font-bold text-slate-900 dark:text-white mt-1 truncate">
                {task.title}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular mt-1.5">
                {task.minWords}–{task.maxWords} {tText(t.wordsLabel, user.language)}
              </div>
            </button>
          );
        })}
      </div>

      {/* Writing & Mediation Workbench */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Scenario, Source Text & Rubric */}
        <section className="lg:col-span-5 bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-700/80 rounded-3xl shadow-soft p-6 space-y-5">
          <div>
            <div className="text-xs text-orange-600 dark:text-orange-400 font-mono-tabular font-bold">
              {activeTask.level} · {activeTask.minWords}–{activeTask.maxWords}{" "}
              {tText(t.wordsLabel, user.language)}
            </div>
            <h2 className="font-display text-xl font-extrabold text-slate-900 dark:text-white mt-1">{activeTask.title}</h2>
          </div>

          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {tText(activeTask.scenario, user.language)}
          </p>

          <div className="p-4 bg-orange-50/80 dark:bg-orange-950/30 border border-orange-200/80 dark:border-orange-800/50 rounded-2xl text-sm text-slate-800 dark:text-slate-100 leading-relaxed">
            {tText(activeTask.instructions, user.language)}
          </div>

          {activeTask.sourceText && (
            <div className="space-y-2">
              <div className="text-xs font-extrabold text-[#2563EB] dark:text-blue-400">
                {tText(t.sourceLabel, user.language)}
              </div>
              <div
                dir="ltr"
                className="p-4 bg-slate-50 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 rounded-2xl text-sm leading-relaxed text-slate-800 dark:text-slate-100 whitespace-pre-line"
              >
                {activeTask.sourceText}
              </div>
            </div>
          )}

          <div className="space-y-2 pt-3 border-t border-slate-100 dark:border-slate-700/70">
            <div className="text-xs font-extrabold text-slate-900 dark:text-white">
              {tText(t.rubricLabel, user.language)}
            </div>
            <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
              {activeTask.rubric.map((r, ri) => (
                <li key={ri} className="flex items-start gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-orange-500 shrink-0 mt-0.5" />
                  <span>{tText(r, user.language)}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Right: Editor & AI Evaluation */}
        <section className="lg:col-span-7 space-y-5">
          <form onSubmit={handleEvaluate} className="bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-700/80 rounded-3xl shadow-soft p-6 space-y-4">
            <div className="space-y-2">
              <div className="text-xs font-bold text-slate-500 dark:text-slate-400">
                {tText(t.connectorsLabel, user.language)}
              </div>
              <div dir="ltr" className="flex flex-wrap gap-2">
                {activeTask.connectors.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => insertConnector(c)}
                    className="px-2.5 py-1 text-xs font-bold bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900/60 text-[#2563EB] dark:text-blue-300 rounded-xl border border-blue-200/80 dark:border-blue-800/60 transition-colors cursor-pointer"
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <label htmlFor="prod-textarea" className="text-sm font-extrabold text-slate-900 dark:text-white">
                  {tText(t.yourTextLabel, user.language)}
                </label>
                <span className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
                  {wordCount} / {activeTask.minWords}–{activeTask.maxWords}{" "}
                  {tText(t.wordsLabel, user.language)}
                </span>
              </div>
              <textarea
                id="prod-textarea"
                dir="ltr"
                rows={8}
                value={responseText}
                onChange={(e) => setResponseText(e.target.value)}
                placeholder="Escribe tu texto aquí en español..."
                className="w-full px-4 py-3 text-base bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB] leading-relaxed"
              />
            </div>

            {errorMsg && (
              <div className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs sm:text-sm text-rose-800 dark:text-rose-200">
                {errorMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={evaluating}
              className="px-6 py-3 bg-aulaviva-gradient hover:opacity-95 disabled:opacity-60 text-white text-sm font-display font-bold rounded-2xl shadow-lg shadow-blue-600/20 transition-all inline-flex items-center gap-2 cursor-pointer"
            >
              {evaluating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              <span>
                {evaluating ? tText(t.evaluating, user.language) : tText(t.evaluateBtn, user.language)}
              </span>
            </button>
          </form>

          {latestEvaluation && (
            <div className="bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-700/80 rounded-3xl shadow-soft p-6 space-y-5">
              <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-700/70">
                <div className="text-sm font-bold text-slate-900 dark:text-white">
                  CEFR: <span className="font-mono-tabular text-[#7C3AED] dark:text-violet-400">{latestEvaluation.estimatedCefr}</span>
                </div>
                <div className="text-2xl font-extrabold font-mono-tabular text-emerald-600 dark:text-emerald-400">
                  {latestEvaluation.score}/100
                </div>
              </div>

              <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                {latestEvaluation.detailedFeedback}
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-4 bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 rounded-2xl space-y-2">
                  <div className="text-xs font-bold text-emerald-900 dark:text-emerald-200">
                    {tText(t.strengthsLabel, user.language)}
                  </div>
                  <ul className="space-y-1 text-xs text-emerald-900 dark:text-emerald-200 leading-relaxed">
                    {latestEvaluation.strengths.map((s, i) => (
                      <li key={i}>• {s}</li>
                    ))}
                  </ul>
                </div>

                <div className="p-4 bg-orange-50/80 dark:bg-orange-950/30 border border-orange-200/80 dark:border-orange-800/60 rounded-2xl space-y-2">
                  <div className="text-xs font-bold text-orange-700 dark:text-orange-400">
                    {tText(t.improvementsLabel, user.language)}
                  </div>
                  <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                    {latestEvaluation.improvements.map((s, i) => (
                      <li key={i}>• {s}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900 dark:text-white">
                    {tText(t.correctedLabel, user.language)}
                  </span>
                  <button
                    type="button"
                    onClick={() => speakSpanish(latestEvaluation.correctedText)}
                    className="text-xs font-bold text-[#2563EB] dark:text-blue-400 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>{tText(UI_STRINGS.grammar.listenBtn, user.language)}</span>
                  </button>
                </div>
                <div
                  dir="ltr"
                  className="p-4 bg-slate-50 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 rounded-2xl text-base leading-relaxed text-slate-900 dark:text-white"
                >
                  {latestEvaluation.correctedText}
                </div>
              </div>
            </div>
          )}

          {user.stats.productionSubmissions.length > 0 && (
            <div className="bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-700/80 rounded-3xl shadow-soft p-6 space-y-3">
              <h3 className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
                {tText(t.historyTitle, user.language)}
              </h3>
              <div className="divide-y divide-slate-100 dark:divide-slate-700/70">
                {user.stats.productionSubmissions.slice(0, 5).map((sub) => (
                  <div key={sub.id} className="py-3 flex items-center justify-between gap-4 text-sm">
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 dark:text-white truncate">{sub.taskTitle}</div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
                        {sub.submittedAt.slice(0, 10)} · {sub.evaluation.estimatedCefr}
                      </div>
                    </div>
                    <span className="font-mono-tabular font-extrabold text-[#2563EB] dark:text-blue-400 shrink-0">
                      {sub.evaluation.score}/100
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
