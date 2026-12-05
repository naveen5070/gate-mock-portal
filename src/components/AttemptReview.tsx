import React, { useMemo, useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  MinusCircle,
  RotateCcw,
  Sparkles,
  Trophy,
  XCircle,
} from "lucide-react";
import { SUBJECT_META, formatMarks } from "../../shared/scoring";
import type { LlmSettings, MockTest, SubjectCode, TestAttempt } from "../../shared/types";
import { explainQuestionApi } from "../lib/api";
import { LeaderboardModal } from "./LeaderboardModal";

interface Props {
  attempt: TestAttempt;
  test: MockTest;
  currentUserId?: string;
  llmSettings: LlmSettings;
  onBack: () => void;
  onRetake: (test: MockTest) => void;
  onSaveGuestAttempt?: () => void;
}

export const AttemptReview: React.FC<Props> = ({
  attempt,
  test,
  currentUserId,
  llmSettings,
  onBack,
  onRetake,
  onSaveGuestAttempt,
}) => {
  const [outcomeFilter, setOutcomeFilter] = useState<"all" | "correct" | "wrong" | "unattempted">(
    "all"
  );
  const [subjectFilter, setSubjectFilter] = useState<SubjectCode | "ALL">("ALL");
  const [aiExplanations, setAiExplanations] = useState<Record<string, string>>({});
  const [loadingExplain, setLoadingExplain] = useState<Record<string, boolean>>({});
  const [doubtInput, setDoubtInput] = useState<Record<string, string>>({});
  const [showLeaderboard, setShowLeaderboard] = useState(false);

  const evalMap = useMemo(() => {
    const m = new Map<string, (typeof attempt.summary.questionResults)[number]>();
    for (const r of attempt.summary.questionResults) {
      m.set(r.questionId, r);
    }
    return m;
  }, [attempt.summary.questionResults]);

  const filteredQuestions = useMemo(() => {
    return test.questions.filter((q) => {
      const ev = evalMap.get(q.id);
      if (outcomeFilter !== "all" && ev?.outcome !== outcomeFilter) return false;
      if (subjectFilter !== "ALL" && q.subject !== subjectFilter) return false;
      return true;
    });
  }, [test.questions, evalMap, outcomeFilter, subjectFilter]);

  const handleAskAi = async (questionId: string) => {
    setLoadingExplain((p) => ({ ...p, [questionId]: true }));
    try {
      const res = await explainQuestionApi({
        testId: test.id,
        questionId,
        userDoubt: doubtInput[questionId]?.trim() || undefined,
        llmSettings,
      });
      setAiExplanations((p) => ({ ...p, [questionId]: res.explanation }));
    } catch (err) {
      setAiExplanations((p) => ({
        ...p,
        [questionId]:
          err instanceof Error ? `AI Tutor error: ${err.message}` : "Failed to fetch AI explanation.",
      }));
    } finally {
      setLoadingExplain((p) => ({ ...p, [questionId]: false }));
    }
  };

  const s = attempt.summary;

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      {!currentUserId && onSaveGuestAttempt && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-300 bg-indigo-50 px-5 py-3.5 text-xs text-indigo-950">
          <div>
            <strong>Guest Preview Mode:</strong> You scored{" "}
            <strong>{formatMarks(s.obtainedMarks)} / {s.totalMarks}</strong>
            {attempt.rank ? ` (Projected Rank #${attempt.rank} / ${attempt.totalAttemptedUsers})` : ""}. Create a free account or sign in to save this attempt, claim your rank, and build Mistake Redemption Mocks!
          </div>
          <button
            onClick={onSaveGuestAttempt}
            className="rounded-xl bg-indigo-600 px-4 py-2 font-bold text-white shadow hover:bg-indigo-700"
          >
            Save Score & Claim Rank →
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            className="flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" /> Back
          </button>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-extrabold text-slate-900">{attempt.testTitle}</h2>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                  attempt.origin === "imported"
                    ? "bg-indigo-100 text-indigo-800"
                    : "bg-emerald-100 text-emerald-800"
                }`}
              >
                {attempt.origin === "imported" ? "Completed" : "New Attempt"}
              </span>
            </div>
            <p className="text-xs text-slate-500">
              Submitted {new Date(attempt.submittedAt).toLocaleDateString()} · Time Spent:{" "}
              {Math.round(attempt.timeSpentSeconds / 60)} mins
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowLeaderboard(true)}
            className="flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-bold text-amber-800 hover:bg-amber-100"
          >
            <Trophy className="h-3.5 w-3.5" /> Leaderboard
          </button>
          <button
            onClick={() => onRetake(test)}
            className="flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-indigo-700"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Retake This Mock Fresh
          </button>
        </div>
      </div>

      {/* Top KPI Cards */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
        <div className="rounded-2xl border border-indigo-200 bg-indigo-50/70 p-4">
          <div className="text-xs font-semibold text-indigo-700">Total Score</div>
          <div className="mt-1 text-2xl font-extrabold text-indigo-950">
            {formatMarks(s.obtainedMarks)}{" "}
            <span className="text-sm font-medium text-indigo-600">/ {s.totalMarks}</span>
          </div>
        </div>
        <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
          <div className="text-xs font-semibold text-amber-800">Mock Rank</div>
          <div className="mt-1 text-2xl font-extrabold text-amber-900">
            {attempt.rank ? `#${attempt.rank}` : "—"}
            {attempt.totalAttemptedUsers ? (
              <span className="text-xs font-semibold text-amber-700">
                {" "}
                / {attempt.totalAttemptedUsers}
              </span>
            ) : null}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-semibold text-slate-500">General Aptitude</div>
          <div className="mt-1 text-2xl font-extrabold text-slate-900">
            {formatMarks(s.aptitudeMarks)}{" "}
            <span className="text-sm font-medium text-slate-400">/ {s.aptitudeMaxMarks}</span>
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-semibold text-slate-500">Accuracy</div>
          <div className="mt-1 text-2xl font-extrabold text-emerald-700">{s.accuracy}%</div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-semibold text-slate-500">C / W / Unattempted</div>
          <div className="mt-1 text-lg font-extrabold text-slate-900">
            <span className="text-emerald-600">{s.correct}</span> /{" "}
            <span className="text-rose-600">{s.wrong}</span> /{" "}
            <span className="text-slate-500">{s.unattempted}</span>
          </div>
        </div>
      </div>

      {/* Subject Breakdown Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 bg-slate-50 px-5 py-3">
          <h3 className="text-sm font-bold text-slate-900">Subject-Wise Score Breakdown</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50/70 text-[11px] uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Subject</th>
                <th className="px-4 py-2.5">Questions</th>
                <th className="px-4 py-2.5 text-emerald-700">Correct</th>
                <th className="px-4 py-2.5 text-rose-700">Wrong</th>
                <th className="px-4 py-2.5 text-slate-500">Unattempted</th>
                <th className="px-4 py-2.5">Accuracy</th>
                <th className="px-4 py-2.5 text-right">Score</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {s.subjectBreakdown.map((sb) => {
                const isWeakGroup = ["EM", "CN", "COA", "DMS"].includes(sb.subject);
                return (
                  <tr key={sb.subject} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-semibold text-slate-900">
                      {sb.subjectName}
                      {isWeakGroup && sb.correct === 0 && (
                        <span className="ml-2 rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-700">
                          0 Correct
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2.5">{sb.totalQuestions}</td>
                    <td className="px-4 py-2.5 font-semibold text-emerald-700">{sb.correct}</td>
                    <td className="px-4 py-2.5 font-semibold text-rose-600">{sb.wrong}</td>
                    <td className="px-4 py-2.5 text-slate-500">{sb.unattempted}</td>
                    <td className="px-4 py-2.5">{sb.accuracy}%</td>
                    <td className="px-4 py-2.5 text-right font-mono font-bold text-slate-900">
                      {formatMarks(sb.obtainedMarks)} / {sb.maxMarks}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Filter Bar for Question Review */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {(["all", "correct", "wrong", "unattempted"] as const).map((f) => (
            <button
              key={f}
              onClick={() => setOutcomeFilter(f)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize transition ${
                outcomeFilter === f
                  ? "bg-slate-900 text-white"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              {f}
            </button>
          ))}
        </div>

        <select
          value={subjectFilter}
          onChange={(e) => setSubjectFilter(e.target.value as SubjectCode | "ALL")}
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800"
        >
          <option value="ALL">All Subjects ({test.questions.length} Qs)</option>
          {s.subjectBreakdown.map((sb) => (
            <option key={sb.subject} value={sb.subject}>
              {SUBJECT_META[sb.subject].short} ({sb.totalQuestions} Qs)
            </option>
          ))}
        </select>
      </div>

      {/* Question Cards */}
      <div className="space-y-4">
        {filteredQuestions.map((q) => {
          const ev = evalMap.get(q.id)!;
          const badge =
            ev.outcome === "correct" ? (
              <span className="flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
                <CheckCircle2 className="h-3.5 w-3.5" /> +{formatMarks(ev.marksAwarded)}
              </span>
            ) : ev.outcome === "wrong" ? (
              <span className="flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-bold text-rose-800">
                <XCircle className="h-3.5 w-3.5" /> {formatMarks(ev.marksAwarded)}
              </span>
            ) : (
              <span className="flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-600">
                <MinusCircle className="h-3.5 w-3.5" /> Unattempted (0)
              </span>
            );

          return (
            <div
              key={q.id}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-extrabold text-slate-900">Q{q.qNo}</span>
                  <span className="rounded bg-indigo-50 px-2 py-0.5 font-semibold text-indigo-700">
                    {SUBJECT_META[q.subject].short}
                  </span>
                  <span className="text-slate-500">{q.topic}</span>
                  <span className="rounded bg-slate-100 px-2 py-0.5 font-semibold text-slate-700">
                    {q.type} · {q.marks}M
                  </span>
                  {q.originBadge && (
                    <span
                      className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                        q.originBadge === "AI"
                          ? "bg-violet-100 text-violet-800"
                          : "bg-sky-100 text-sky-800"
                      }`}
                    >
                      {q.originBadge}
                    </span>
                  )}
                </div>
                {badge}
              </div>

              <p className="whitespace-pre-line text-sm text-slate-900">{q.prompt}</p>
              {q.diagramSvg && (
                <div
                  className="mt-3 flex justify-center overflow-x-auto rounded-xl border border-slate-200 bg-slate-50 p-3 [&_svg]:h-auto [&_svg]:max-w-full"
                  dangerouslySetInnerHTML={{ __html: q.diagramSvg }}
                />
              )}
              {q.codeSnippet && (
                <pre className="mt-3 overflow-x-auto rounded-lg bg-slate-900 p-3 text-xs text-emerald-300">
                  <code>{q.codeSnippet}</code>
                </pre>
              )}

              {q.options && (
                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {q.options.map((opt) => {
                    const correctArr = Array.isArray(q.correctAnswer)
                      ? q.correctAnswer
                      : [String(q.correctAnswer)];
                    const userArr = Array.isArray(ev.userAnswer)
                      ? ev.userAnswer
                      : ev.userAnswer
                        ? [String(ev.userAnswer)]
                        : [];
                    const isCorrectOpt = correctArr.includes(opt.key);
                    const isUserOpt = userArr.includes(opt.key);

                    let cls = "border-slate-200 bg-slate-50/50 text-slate-700";
                    if (isCorrectOpt) {
                      cls = "border-emerald-400 bg-emerald-50 text-emerald-900 font-medium";
                    } else if (isUserOpt && !isCorrectOpt) {
                      cls = "border-rose-400 bg-rose-50 text-rose-900";
                    }

                    return (
                      <div
                        key={opt.key}
                        className={`rounded-lg border px-3 py-2 text-xs ${cls}`}
                      >
                        <strong>{opt.key})</strong> {opt.text}
                        {isUserOpt && (
                          <span className="ml-2 text-[10px] font-bold uppercase">
                            (Your choice)
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {q.type === "NAT" && (
                <div className="mt-3 flex flex-wrap gap-4 rounded-lg bg-slate-50 px-3 py-2 text-xs">
                  <span>
                    Your Answer:{" "}
                    <strong className="font-mono">
                      {ev.userAnswer ? String(ev.userAnswer) : "Not Answered"}
                    </strong>
                  </span>
                  <span className="text-emerald-700">
                    Correct Answer:{" "}
                    <strong className="font-mono">{String(q.correctAnswer)}</strong>
                  </span>
                </div>
              )}

              <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700">
                <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                  <strong className="text-slate-900">Detailed Step-by-Step Solution:</strong>
                  {q.isWorkedExample && (
                    <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-bold text-sky-800">
                      Worked Example (Unscored)
                    </span>
                  )}
                </div>
                <div className="whitespace-pre-line leading-relaxed">
                  {q.detailedSolution || q.explanation}
                </div>
                {q.misconception && (
                  <div className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-[11px] text-amber-950">
                    <strong>Common Trap: </strong>
                    {q.misconception}
                  </div>
                )}
              </div>

              {/* AI Tutor Deep Explanation */}
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={doubtInput[q.id] || ""}
                  onChange={(e) =>
                    setDoubtInput((p) => ({ ...p, [q.id]: e.target.value }))
                  }
                  placeholder="Optional doubt (e.g. Why isn't option B right?)..."
                  className="min-w-[240px] flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-indigo-500 focus:outline-none"
                />
                <button
                  disabled={loadingExplain[q.id]}
                  onClick={() => handleAskAi(q.id)}
                  className="flex items-center gap-1.5 rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {loadingExplain[q.id] ? "Thinking..." : "Ask Gemini Tutor"}
                </button>
              </div>

              {aiExplanations[q.id] && (
                <div className="mt-2 whitespace-pre-line rounded-xl border border-indigo-200 bg-indigo-50/70 p-3 text-xs leading-relaxed text-indigo-950">
                  <strong className="mb-1 block text-indigo-700">AI Tutor Explanation:</strong>
                  {aiExplanations[q.id]}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {showLeaderboard && (
        <LeaderboardModal
          testId={test.id}
          testTitle={test.title}
          currentUserId={currentUserId}
          onClose={() => setShowLeaderboard(false)}
        />
      )}
    </div>
  );
};
