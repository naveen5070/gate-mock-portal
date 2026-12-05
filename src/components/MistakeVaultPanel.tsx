import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Play,
  RotateCcw,
  Sparkles,
  Target,
} from "lucide-react";
import { SUBJECT_META, SUBJECT_ORDER } from "../../shared/scoring";
import type {
  AuthUser,
  LlmSettings,
  MistakeItem,
  MockTest,
  PortalDatabase,
  SubjectCode,
} from "../../shared/types";
import { generateMistakeTestApi } from "../lib/api";

interface Props {
  user: AuthUser | null;
  mistakes: MistakeItem[];
  llmSettings: LlmSettings;
  onRequireLogin: () => void;
  onStartTest: (test: MockTest, db: PortalDatabase) => void;
}

export const MistakeVaultPanel: React.FC<Props> = ({
  user,
  mistakes,
  llmSettings,
  onRequireLogin,
  onStartTest,
}) => {
  const [subject, setSubject] = useState<SubjectCode | "ALL">("ALL");
  const [kind, setKind] = useState<"full" | "subject">("full");
  const [mode, setMode] = useState<"exact" | "transfer" | "ai_twin">("transfer");
  const [includeRectified, setIncludeRectified] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<"active" | "rectified" | "all">("active");

  const activeCount = mistakes.filter((m) => m.status === "active").length;
  const rectifiedCount = mistakes.filter((m) => m.status === "rectified").length;

  const subjectCounts = useMemo(() => {
    const map = new Map<SubjectCode, { active: number; rectified: number }>();
    for (const m of mistakes) {
      const cur = map.get(m.subject) ?? { active: 0, rectified: 0 };
      if (m.status === "active") cur.active += 1;
      else cur.rectified += 1;
      map.set(m.subject, cur);
    }
    return map;
  }, [mistakes]);

  const filteredList = useMemo(() => {
    return mistakes.filter((m) => {
      if (statusFilter !== "all" && m.status !== statusFilter) return false;
      if (subject !== "ALL" && m.subject !== subject) return false;
      return true;
    });
  }, [mistakes, statusFilter, subject]);

  const handleGenerate = async () => {
    if (!user) {
      onRequireLogin();
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await generateMistakeTestApi({
        mode,
        subject,
        kind,
        includeRectified,
        llmSettings,
      });
      onStartTest(res.test, res.db);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to generate mistake test");
    } finally {
      setLoading(false);
    }
  };

  if (!user) {
    return (
      <div className="rounded-2xl border border-indigo-200 bg-white p-8 text-center shadow-sm">
        <Target className="mx-auto mb-3 h-10 w-10 text-indigo-600" />
        <h3 className="text-base font-extrabold text-slate-900">
          Sign In to Build Your Personal Mistake-Only Mock Tests
        </h3>
        <p className="mx-auto mt-1 max-w-md text-xs text-slate-600">
          Every wrong answer across your Full-Length and Subject tests is automatically saved here so you can re-attempt and rectify them.
        </p>
        <button
          onClick={onRequireLogin}
          className="mt-4 rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-indigo-700"
        >
          Sign In / Create Account
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header & Generator Card */}
      <div className="rounded-2xl border border-rose-200 bg-gradient-to-r from-rose-50 via-white to-amber-50 p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-rose-600" />
              <h2 className="text-base font-extrabold text-slate-900">
                Mistake Redemption Mock Generator
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-600">
              Generate a full-length (up to 65 Qs) or subject mock exclusively from the questions you got wrong in previous tests. Solving a mistake correctly marks it <strong>Rectified</strong>!
            </p>
          </div>

          <div className="flex gap-3">
            <div className="rounded-xl border border-rose-200 bg-white px-4 py-2 text-center">
              <div className="text-[10px] font-bold uppercase text-rose-600">Active Mistakes</div>
              <div className="text-xl font-extrabold text-rose-700">{activeCount}</div>
            </div>
            <div className="rounded-xl border border-emerald-200 bg-white px-4 py-2 text-center">
              <div className="text-[10px] font-bold uppercase text-emerald-600">Rectified</div>
              <div className="text-xl font-extrabold text-emerald-700">{rectifiedCount}</div>
            </div>
          </div>
        </div>

        {/* Builder Controls */}
        <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Subject Scope</label>
            <select
              value={subject}
              onChange={(e) => setSubject(e.target.value as SubjectCode | "ALL")}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
            >
              <option value="ALL">All Subjects ({activeCount} active)</option>
              {SUBJECT_ORDER.map((c) => {
                const cnt = subjectCounts.get(c)?.active ?? 0;
                return (
                  <option key={c} value={c}>
                    {SUBJECT_META[c].short} ({cnt} active)
                  </option>
                );
              })}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Test Format</label>
            <select
              value={kind}
              onChange={(e) => setKind(e.target.value as "full" | "subject")}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
            >
              <option value="full">Full-Length Mock (up to 65 Qs · 180m)</option>
              <option value="subject">Focused Mistake Drill (up to 25 Qs)</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Question Mode</label>
            <select
              value={mode}
              onChange={(e) => setMode(e.target.value as "exact" | "transfer" | "ai_twin")}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
            >
              <option value="transfer">Transfer Progression (Worked → Matched → Unseen)</option>
              <option value="exact">Exact Past Mistake Questions</option>
              <option value="ai_twin">AI Mistake-Twin (Fresh Variants)</option>
            </select>
          </div>

          <div className="flex items-end">
            <button
              disabled={loading || (activeCount === 0 && !includeRectified)}
              onClick={handleGenerate}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2.5 text-xs font-bold text-white shadow hover:bg-rose-700 disabled:opacity-50"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> Building...
                </>
              ) : mode === "ai_twin" ? (
                <>
                  <Sparkles className="h-4 w-4" /> Launch AI Mistake Mock
                </>
              ) : (
                <>
                  <Play className="h-4 w-4" /> Start Mistake Mock
                </>
              )}
            </button>
          </div>
        </div>

        <label className="mt-3 flex cursor-pointer items-center gap-2 text-xs text-slate-700">
          <input
            type="checkbox"
            checked={includeRectified}
            onChange={(e) => setIncludeRectified(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300"
          />
          Include already rectified questions as well (for extra revision)
        </label>

        {error && (
          <div className="mt-3 rounded-lg border border-rose-300 bg-rose-50 p-2.5 text-xs text-rose-800">
            {error}
          </div>
        )}
      </div>

      {/* Mistake List */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3.5">
          <h3 className="text-sm font-bold text-slate-900">
            Your Wrong Questions Vault ({filteredList.length})
          </h3>
          <div className="flex gap-1.5 text-xs">
            {(["active", "rectified", "all"] as const).map((st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`rounded-lg px-3 py-1 font-semibold capitalize ${
                  statusFilter === st
                    ? "bg-slate-900 text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        {filteredList.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            {activeCount === 0
              ? "Clean slate! No active mistakes in this filter."
              : "No mistakes match this subject/status filter."}
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredList.slice(0, 60).map((m) => (
              <div key={m.questionKey} className="p-4 hover:bg-slate-50">
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-indigo-50 px-2 py-0.5 font-bold text-indigo-700">
                      {SUBJECT_META[m.subject].short}
                    </span>
                    <span className="font-semibold text-slate-800">{m.topic}</span>
                    <span className="text-slate-400">· from {m.testTitle}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-rose-50 px-2 py-0.5 text-[11px] font-bold text-rose-700">
                      Missed {m.wrongCount}×
                    </span>
                    {m.status === "rectified" ? (
                      <span className="flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                        <CheckCircle2 className="h-3 w-3" /> Rectified
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                        <RotateCcw className="h-3 w-3" /> Active Mistake
                      </span>
                    )}
                  </div>
                </div>
                <p className="line-clamp-2 text-xs text-slate-700">{m.question.prompt}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
