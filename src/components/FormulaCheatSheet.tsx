import React, { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  Bookmark,
  ChevronDown,
  ChevronUp,
  Flame,
  Lock,
  Loader2,
  Play,
  Search,
  Sparkles,
  Target,
} from "lucide-react";
import type { FormulaEntry } from "../../shared/formulaSheet";
import { SUBJECT_META, SUBJECT_ORDER } from "../../shared/scoring";
import type {
  AuthUser,
  LlmSettings,
  MistakeItem,
  SubjectCode,
} from "../../shared/types";
import {
  fetchFormulaCheatSheet,
  generatePersonalizedCheatSheetApi,
  type PersonalizedCheatSheetResponse,
} from "../lib/api";

interface Props {
  user: AuthUser | null;
  mistakes: MistakeItem[];
  llmSettings: LlmSettings;
  onStartTopicTest: (subject: SubjectCode) => void;
  onGoToMistakeMock: () => void;
  onRequireLogin: () => void;
}

const BOOKMARK_STORAGE_KEY = "gate_portal_formula_bookmarks_v1";

export const FormulaCheatSheet: React.FC<Props> = ({
  user,
  mistakes,
  llmSettings,
  onStartTopicTest,
  onGoToMistakeMock,
  onRequireLogin,
}) => {
  const activeMistakes = useMemo(
    () => mistakes.filter((m) => m.status === "active"),
    [mistakes]
  );

  const [formulaEntries, setFormulaEntries] = useState<FormulaEntry[]>([]);
  const [formulaLoading, setFormulaLoading] = useState(true);
  const [formulaError, setFormulaError] = useState<string | null>(null);
  const [selectedSubject, setSelectedSubject] = useState<
    SubjectCode | "ALL" | "GAPS" | "MY_MISTAKES"
  >(user ? (activeMistakes.length > 0 ? "MY_MISTAKES" : "GAPS") : "EM");
  const [query, setQuery] = useState("");
  const [onlyStarred, setOnlyStarred] = useState(false);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [aiSheet, setAiSheet] = useState<PersonalizedCheatSheetResponse | null>(null);
  const [loadingAiSheet, setLoadingAiSheet] = useState(false);
  const [aiSheetErr, setAiSheetErr] = useState<string | null>(null);

  const [starred, setStarred] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(BOOKMARK_STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  const userId = user?.id;

  useEffect(() => {
    let cancelled = false;
    setFormulaEntries([]);
    setFormulaLoading(true);
    setFormulaError(null);
    setAiSheet(null);
    setAiSheetErr(null);
    if (!userId) setSelectedSubject("EM");

    fetchFormulaCheatSheet()
      .then((entries) => {
        if (!cancelled) setFormulaEntries(entries);
      })
      .catch((err) => {
        if (!cancelled) {
          setFormulaError(err instanceof Error ? err.message : "Could not load formula cheat sheet");
        }
      })
      .finally(() => {
        if (!cancelled) setFormulaLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [userId]);

  const toggleStar = (id: string) => {
    setStarred((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      localStorage.setItem(BOOKMARK_STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  };

  // Group user's active mistakes by subject and topic
  const mistakeStatsBySubject = useMemo(() => {
    const counts = new Map<SubjectCode, number>();
    for (const m of activeMistakes) {
      counts.set(m.subject, (counts.get(m.subject) ?? 0) + 1);
    }
    return counts;
  }, [activeMistakes]);

  const mistakeSubjectsSet = useMemo(
    () => new Set<SubjectCode>(Array.from(mistakeStatsBySubject.keys())),
    [mistakeStatsBySubject]
  );

  const topWeakSubjects = useMemo(
    () =>
      Array.from(mistakeStatsBySubject.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5),
    [mistakeStatsBySubject]
  );

  const selectSubject = (subject: typeof selectedSubject) => {
    if (!user && subject !== "EM") {
      onRequireLogin();
      return;
    }
    setSelectedSubject(subject);
  };

  const isLoggedIn = Boolean(user);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return formulaEntries.filter((item) => {
      if (!isLoggedIn && item.subject !== "EM") return false;
      if (selectedSubject === "MY_MISTAKES") {
        if (activeMistakes.length > 0 && !mistakeSubjectsSet.has(item.subject)) {
          return false;
        }
      } else if (selectedSubject === "GAPS") {
        if (!["EM", "CN", "COA", "DMS"].includes(item.subject)) return false;
      } else if (selectedSubject !== "ALL") {
        if (item.subject !== selectedSubject) return false;
      }
      if (onlyStarred && !starred.includes(item.id)) return false;
      if (q) {
        const hay =
          `${item.topic} ${item.formula} ${item.trapWarning} ${SUBJECT_META[item.subject].name}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    }).sort((a, b) => {
      const ca = mistakeStatsBySubject.get(a.subject) ?? 0;
      const cb = mistakeStatsBySubject.get(b.subject) ?? 0;
      return cb - ca;
    });
  }, [
    selectedSubject,
    query,
    onlyStarred,
    starred,
    activeMistakes.length,
    mistakeSubjectsSet,
    mistakeStatsBySubject,
    formulaEntries,
    isLoggedIn,
  ]);

  // Unique topic-based personal cards extracted directly from user's wrong questions
  const personalMistakeCards = useMemo(() => {
    if (selectedSubject !== "MY_MISTAKES") return [];
    const seenTopics = new Set<string>();
    const list: MistakeItem[] = [];
    for (const m of activeMistakes) {
      const k = `${m.subject}:${m.topic}`;
      if (seenTopics.has(k)) continue;
      seenTopics.add(k);
      if (query.trim()) {
        const q = query.trim().toLowerCase();
        if (
          !`${m.topic} ${m.question.prompt} ${m.question.explanation}`
            .toLowerCase()
            .includes(q)
        ) {
          continue;
        }
      }
      list.push(m);
    }
    return list.slice(0, 12);
  }, [selectedSubject, activeMistakes, query]);

  const handleGenerateAiSheet = async () => {
    if (!user) {
      onRequireLogin();
      return;
    }
    setLoadingAiSheet(true);
    setAiSheetErr(null);
    try {
      const res = await generatePersonalizedCheatSheetApi({ llmSettings });
      setAiSheet(res);
    } catch (err) {
      setAiSheetErr(err instanceof Error ? err.message : "Could not generate cheat sheet");
    } finally {
      setLoadingAiSheet(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="rounded-2xl border border-indigo-200 bg-gradient-to-r from-indigo-50 via-white to-amber-50 p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Flame className="h-5 w-5 text-amber-600" />
              <h2 className="text-base font-extrabold text-slate-900">
                Personalized Mistake &amp; Most-Repeated Formula Cheat Sheet
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-600">
              {user
                ? "Tailored to the exact questions & formulas you missed, plus core GATE CS concepts with step-by-step derivations."
                : "Review Engineering Mathematics formulas, common traps, and worked examples."}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setOnlyStarred((v) => !v)}
              className={`flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                onlyStarred
                  ? "border-amber-400 bg-amber-100 text-amber-900"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              <Bookmark className="h-3.5 w-3.5" />
              Saved ({starred.length})
            </button>
            {activeMistakes.length > 0 && (
              <button
                onClick={onGoToMistakeMock}
                className="flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-bold text-white shadow hover:bg-rose-700"
              >
                <Target className="h-3.5 w-3.5" /> Drill My {activeMistakes.length} Mistakes
              </button>
            )}
          </div>
        </div>

        {/* Search */}
        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                user
                  ? "Search formulas or mistake topics (e.g., Eigenvalues, Cache, CIDR, Master Theorem)..."
                  : "Search Engineering Mathematics formulas (e.g., Eigenvalues, Probability, Linear Algebra)..."
              }
              className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-xs focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </div>

        {/* Filter Pills */}
        <div className="mt-3 flex flex-wrap gap-1.5">
          <button
            onClick={() => selectSubject("MY_MISTAKES")}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
              selectedSubject === "MY_MISTAKES"
                ? "bg-rose-600 text-white shadow-sm"
                : "border border-rose-200 bg-white text-rose-700 hover:bg-rose-50"
            }`}
          >
            <AlertTriangle className="h-3.5 w-3.5" />
            My Mistake Cheat Sheet ({activeMistakes.length})
            {!user && <Lock className="h-3 w-3" />}
          </button>
          <button
            onClick={() => selectSubject("GAPS")}
            className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
              selectedSubject === "GAPS"
                ? "bg-amber-600 text-white"
                : "border border-amber-200 bg-white text-amber-800 hover:bg-amber-50"
            }`}
          >
            Core 4 (EM · DMS · COA · CN)
            {!user && <Lock className="ml-1 inline h-3 w-3" />}
          </button>
          <button
            onClick={() => selectSubject("ALL")}
            className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
              selectedSubject === "ALL"
                ? "bg-slate-900 text-white"
                : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            All Subjects
            {!user && <Lock className="ml-1 inline h-3 w-3" />}
          </button>
          {SUBJECT_ORDER.map((code) => (
            <button
              key={code}
              onClick={() => selectSubject(code)}
              className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                selectedSubject === code
                  ? "bg-indigo-600 text-white"
                  : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              {SUBJECT_META[code].short}
              {!user && code !== "EM" && <Lock className="ml-1 inline h-3 w-3" />}
              {(mistakeStatsBySubject.get(code) ?? 0) > 0 && (
                <span className="ml-1 rounded-full bg-rose-100 px-1.5 text-[10px] font-bold text-rose-700">
                  {mistakeStatsBySubject.get(code)}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {!user && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3">
          <p className="text-xs text-indigo-900">
            Engineering Mathematics is open to everyone. Create a free account to unlock the other subject cheat sheets.
          </p>
          <button
            onClick={onRequireLogin}
            className="rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-indigo-700"
          >
            Sign Up to Unlock
          </button>
        </div>
      )}

      {/* Personalized Mistake Summary & AI Rescue Sheet Banner */}
      {selectedSubject === "MY_MISTAKES" && (
        <div className="rounded-2xl border border-rose-200 bg-white p-5 shadow-sm">
          {!user ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">
                  Personalized Cheat Sheet Unlocks With Your Attempts
                </h3>
                <p className="mt-0.5 text-xs text-slate-600">
                  Sign in or take a mock test to auto-build a custom cheat sheet highlighting the exact formulas &amp; concepts behind your wrong answers.
                </p>
              </div>
              <button
                onClick={onRequireLogin}
                className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700"
              >
                Sign In / Create Account
              </button>
            </div>
          ) : activeMistakes.length === 0 ? (
            <div className="text-xs text-slate-600">
              No active mistakes recorded yet! Attempt a mock test — any wrong answer will automatically add its formula &amp; detailed breakdown here.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900">
                    Your Personalized Weakness Map ({activeMistakes.length} Active Mistakes)
                  </h3>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {topWeakSubjects.map(([code, cnt]) => (
                      <span
                        key={code}
                        className="rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-bold text-rose-800"
                      >
                        {SUBJECT_META[code].short}: {cnt} missed
                      </span>
                    ))}
                  </div>
                </div>
                <button
                  disabled={loadingAiSheet}
                  onClick={handleGenerateAiSheet}
                  className="flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white shadow hover:bg-indigo-700 disabled:opacity-60"
                >
                  {loadingAiSheet ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" /> Generating Rescue Sheet...
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" /> Generate AI Mistake Rescue Sheet
                    </>
                  )}
                </button>
              </div>

              {aiSheetErr && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
                  {aiSheetErr}
                </div>
              )}

              {aiSheet && (
                <div className="space-y-3 rounded-2xl border border-indigo-200 bg-indigo-50/50 p-4">
                  <div className="text-xs font-extrabold text-indigo-950">
                    AI Personalized Diagnosis: <span className="font-normal">{aiSheet.summary}</span>
                  </div>
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    {aiSheet.items.map((it, idx) => (
                      <div
                        key={idx}
                        className="rounded-xl border border-indigo-200 bg-white p-3.5 text-xs shadow-sm"
                      >
                        <div className="mb-1 flex items-center gap-2">
                          <span className="rounded bg-indigo-100 px-2 py-0.5 text-[10px] font-bold text-indigo-800">
                            {SUBJECT_META[it.subject]?.short || it.subject}
                          </span>
                          <strong className="text-slate-900">{it.topic}</strong>
                        </div>
                        <pre className="mt-1.5 whitespace-pre-wrap rounded-lg bg-slate-900 p-2.5 font-mono text-[11px] text-emerald-300">
                          {it.formulaOrRule}
                        </pre>
                        <p className="mt-2 text-rose-800">
                          <strong>Why you missed it: </strong>
                          {it.whyYouMissedIt}
                        </p>
                        <p className="mt-1 text-slate-700">
                          <strong>Checklist: </strong>
                          {it.stepByStepChecklist}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Direct Mistake-Derived Revision Cards */}
              {personalMistakeCards.length > 0 && (
                <div className="border-t border-slate-100 pt-4">
                  <h4 className="mb-2.5 text-xs font-extrabold uppercase tracking-wider text-slate-500">
                    Concepts From Your Actual Wrong Questions ({personalMistakeCards.length})
                  </h4>
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    {personalMistakeCards.map((m) => (
                      <div
                        key={m.questionKey}
                        className="rounded-xl border border-rose-200 bg-rose-50/40 p-3.5 text-xs"
                      >
                        <div className="mb-1 flex items-center justify-between">
                          <span className="font-bold text-rose-900">
                            [{SUBJECT_META[m.subject].short}] {m.topic}
                          </span>
                          <span className="rounded bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                            Missed {m.wrongCount}×
                          </span>
                        </div>
                        <p className="line-clamp-2 text-slate-700">{m.question.prompt}</p>
                        <div className="mt-2 whitespace-pre-line rounded-lg border border-slate-200 bg-white p-2.5 text-[11px] leading-relaxed text-slate-700">
                          <strong className="text-slate-900">How to solve: </strong>
                          {m.question.detailedSolution || m.question.explanation}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Formula Cards Grid */}
      {formulaLoading ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white p-8 text-xs text-slate-600">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading formula cheat sheet...
        </div>
      ) : formulaError ? (
        <div className="flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" /> {formulaError}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
          No formulas match your filter. Try clearing the search or switching subjects.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {filtered.map((item) => {
            const isStarred = starred.includes(item.id);
            const isGap = ["EM", "CN", "COA", "DMS"].includes(item.subject);
            const myMissCount = mistakeStatsBySubject.get(item.subject) ?? 0;
            return (
              <div
                key={item.id}
                className={`flex flex-col justify-between rounded-2xl border bg-white p-5 shadow-sm ${
                  myMissCount > 0 || isGap ? "border-rose-200" : "border-slate-200"
                }`}
              >
                <div>
                  <div className="mb-2.5 flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          myMissCount > 0 || isGap
                            ? "bg-rose-100 text-rose-800"
                            : "bg-indigo-100 text-indigo-800"
                        }`}
                      >
                        {SUBJECT_META[item.subject].short}
                      </span>
                      {myMissCount > 0 && (
                        <span className="rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-bold text-white">
                          {myMissCount} Mistakes Here
                        </span>
                      )}
                    </div>
                    <button
                      onClick={() => toggleStar(item.id)}
                      className={`rounded-lg p-1.5 transition ${
                        isStarred
                          ? "bg-amber-100 text-amber-700"
                          : "text-slate-400 hover:bg-slate-100"
                      }`}
                      title="Bookmark for final revision"
                    >
                      <Bookmark className="h-4 w-4" fill={isStarred ? "currentColor" : "none"} />
                    </button>
                  </div>

                  <h3 className="text-sm font-extrabold text-slate-900">{item.topic}</h3>

                  {/* Formula Box */}
                  <pre className="mt-2.5 whitespace-pre-wrap rounded-xl border border-slate-800 bg-slate-900 p-3.5 font-mono text-xs leading-relaxed text-emerald-300">
                    {item.formula}
                  </pre>

                  {/* Trap Warning */}
                  <div className="mt-2.5 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/70 p-2.5 text-xs text-amber-950">
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                    <div>
                      <strong className="font-bold">GATE Trap: </strong>
                      {item.trapWarning}
                    </div>
                  </div>

                  {/* Micro Example & Expandable Detailed Breakdown */}
                  <div className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-700">
                    <div className="flex items-center justify-between gap-2">
                      <span>
                        <strong className="text-slate-900">Worked Example: </strong>
                        {item.microExample}
                      </span>
                      <button
                        onClick={() =>
                          setExpandedIds((p) => ({ ...p, [item.id]: !p[item.id] }))
                        }
                        className="flex shrink-0 items-center gap-0.5 font-bold text-indigo-700 hover:underline"
                      >
                        {expandedIds[item.id] ? (
                          <>
                            Hide Details <ChevronUp className="h-3.5 w-3.5" />
                          </>
                        ) : (
                          <>
                            Step-by-Step Guide <ChevronDown className="h-3.5 w-3.5" />
                          </>
                        )}
                      </button>
                    </div>
                    {expandedIds[item.id] && (
                      <div className="mt-2.5 space-y-1.5 border-t border-slate-200 pt-2.5 text-[11px] leading-relaxed text-slate-700">
                        <div>
                          <strong className="text-slate-900">1. Why this formula works: </strong>
                          It captures the exact invariant tested in {SUBJECT_META[item.subject].name} ({item.topic}) so you can verify edge cases instead of guessing.
                        </div>
                        <div>
                          <strong className="text-slate-900">2. Step-by-step application: </strong>
                          First identify the given parameters and units from the question, substitute into <code className="rounded bg-slate-200 px-1">{item.formula.split("\n")[0]}</code>, and check the trap condition: <em>{item.trapWarning}</em>
                        </div>
                        <div>
                          <strong className="text-slate-900">3. Sanity check: </strong>
                          Compare against the worked case (<code>{item.microExample}</code>) or click <strong>AI Drill</strong> below for full multi-step worked problems.
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Card Actions */}
                <div className="mt-4 flex justify-end border-t border-slate-100 pt-3">
                  <button
                    onClick={() => onStartTopicTest(item.subject)}
                    className="flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-indigo-600"
                  >
                    <Play className="h-3 w-3" /> Topic Test
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
