import React, { useState } from "react";
import { Loader2, Sparkles, Wand2, X } from "lucide-react";
import { SUBJECT_META, SUBJECT_ORDER } from "../../shared/scoring";
import type { LlmSettings, MockTest, PortalDatabase, SubjectCode } from "../../shared/types";
import { generateMockTest } from "../lib/api";

interface Props {
  initialKind?: "full" | "subject";
  initialSubject?: SubjectCode;
  llmSettings: LlmSettings;
  onClose: () => void;
  onCreated: (test: MockTest, db: PortalDatabase, startImmediately: boolean) => void;
}

export const GeneratorModal: React.FC<Props> = ({
  initialKind = "full",
  initialSubject = "EM",
  llmSettings,
  onClose,
  onCreated,
}) => {
  const [kind, setKind] = useState<"full" | "subject">(initialKind);
  const [subject, setSubject] = useState<SubjectCode>(initialSubject);
  const [questionCount, setQuestionCount] = useState(15);
  const [title, setTitle] = useState("");
  const [difficultyBias, setDifficultyBias] = useState("Authentic GATE CS (Medium-Hard mix)");
  const [useLlm, setUseLlm] = useState(true);
  const [startNow, setStartNow] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGenerate = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await generateMockTest({
        kind,
        subject: kind === "full" ? "ALL" : subject,
        questionCount: kind === "subject" ? questionCount : 65,
        title: title.trim() || undefined,
        difficultyBias,
        useLlm,
        llmSettings,
      });
      if (res.warning) {
        console.warn(res.warning);
      }
      onCreated(res.test, res.db, startNow);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to generate mock test");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
      <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="rounded-lg bg-indigo-100 p-2 text-indigo-700">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900">
                AI Mock Test Generator
              </h3>
              <p className="text-xs text-slate-500">
                Generate fresh 65-Q Full Mocks or Subject Drills via LLM
              </p>
            </div>
          </div>
          <button onClick={onClose} className="rounded p-1 text-slate-400 hover:bg-slate-100">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4">
          {/* Kind Toggle */}
          <div>
            <label className="mb-1.5 block text-xs font-bold text-slate-700">Test Format</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setKind("full")}
                className={`rounded-xl border p-3 text-left text-xs transition ${
                  kind === "full"
                    ? "border-indigo-600 bg-indigo-50 text-indigo-950"
                    : "border-slate-200 hover:bg-slate-50"
                }`}
              >
                <div className="font-bold">Full-Length GATE Mock</div>
                <div className="text-[11px] text-slate-500">65 Qs · 100 Marks · 180 Mins</div>
              </button>
              <button
                type="button"
                onClick={() => setKind("subject")}
                className={`rounded-xl border p-3 text-left text-xs transition ${
                  kind === "subject"
                    ? "border-indigo-600 bg-indigo-50 text-indigo-950"
                    : "border-slate-200 hover:bg-slate-50"
                }`}
              >
                <div className="font-bold">Subject-Wise Mock</div>
                <div className="text-[11px] text-slate-500">Focused single-subject drill</div>
              </button>
            </div>
          </div>

          {kind === "subject" && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">Subject</label>
                <select
                  value={subject}
                  onChange={(e) => setSubject(e.target.value as SubjectCode)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-800"
                >
                  {SUBJECT_ORDER.map((code) => (
                    <option key={code} value={code}>
                      {SUBJECT_META[code].short}
                      {SUBJECT_META[code].group === "weak_target" ? " (Gap Subject)" : ""}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Question Count
                </label>
                <select
                  value={questionCount}
                  onChange={(e) => setQuestionCount(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-800"
                >
                  <option value={10}>10 Questions (30 mins)</option>
                  <option value={15}>15 Questions (45 mins)</option>
                  <option value={20}>20 Questions (60 mins)</option>
                  <option value={25}>25 Questions (60 mins)</option>
                </select>
              </div>
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">
              Custom Test Title (Optional)
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                kind === "full"
                  ? "e.g., GATE CS Mock #16 — Target 60+"
                  : `e.g., ${SUBJECT_META[subject].short} Intensive Drill`
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Difficulty Bias</label>
            <select
              value={difficultyBias}
              onChange={(e) => setDifficultyBias(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-800"
            >
              <option value="Authentic GATE CS (Medium-Hard mix)">
                Authentic GATE CS (Medium-Hard mix)
              </option>
              <option value="Conceptual Foundation (Easy-Medium)">
                Conceptual Foundation (Easy-Medium)
              </option>
              <option value="IIT Ranker Challenge (Hard)">IIT Ranker Challenge (Hard)</option>
            </select>
          </div>

          {/* LLM vs Instant Smart Mode */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <label className="flex cursor-pointer items-start gap-2.5">
              <input
                type="checkbox"
                checked={useLlm}
                onChange={(e) => setUseLlm(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600"
              />
              <div className="text-xs">
                <div className="font-bold text-slate-900">
                  Generate Fresh Questions with AI
                </div>
                <div className="text-[11px] text-slate-600">
                  {llmSettings.apiKey?.trim()
                    ? `Using your configured ${llmSettings.provider.toUpperCase()} API key.`
                    : "Uses portal AI generation (or plug in your own API key in AI Settings for unlimited runs). Uncheck for instant built-in engine."}
                </div>
              </div>
            </label>
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={startNow}
              onChange={(e) => setStartNow(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-indigo-600"
            />
            Launch exam interface immediately after generating
          </label>

          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              onClick={onClose}
              disabled={loading}
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              onClick={handleGenerate}
              disabled={loading}
              className="flex items-center gap-1.5 rounded-lg bg-indigo-600 px-5 py-2 text-xs font-bold text-white shadow hover:bg-indigo-700 disabled:opacity-60"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  {useLlm ? "Generating with AI..." : "Building Test..."}
                </>
              ) : (
                <>
                  <Wand2 className="h-4 w-4" />
                  Generate {kind === "full" ? "65-Q Full Mock" : "Subject Mock"}
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
