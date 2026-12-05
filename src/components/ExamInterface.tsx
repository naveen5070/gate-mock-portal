import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Bookmark,
  Calculator,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eraser,
  FileText,
  Send,
  X,
} from "lucide-react";
import { SUBJECT_META, isResponseAnswered } from "../../shared/scoring";
import type {
  MockTest,
  PaletteStatus,
  Question,
  UserQuestionResponse,
} from "../../shared/types";
import { ScientificCalculator } from "./ScientificCalculator";

interface Props {
  test: MockTest;
  onExit: () => void;
  onSubmit: (payload: {
    testId: string;
    startedAt: string;
    timeSpentSeconds: number;
    responses: Record<string, UserQuestionResponse>;
  }) => Promise<void>;
}

function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
}

export const ExamInterface: React.FC<Props> = ({ test, onExit, onSubmit }) => {
  const startedAtRef = useRef<string>(new Date().toISOString());
  const totalSec = test.durationMinutes * 60;
  const [remainingSec, setRemainingSec] = useState(totalSec);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [showCalc, setShowCalc] = useState(false);
  const [showPaperModal, setShowPaperModal] = useState(false);
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [showExitModal, setShowExitModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [responses, setResponses] = useState<Record<string, UserQuestionResponse>>(() => {
    const init: Record<string, UserQuestionResponse> = {};
    test.questions.forEach((q, idx) => {
      init[q.id] = {
        answer: null,
        status: idx === 0 ? "not_answered" : "not_visited",
        timeSpentSec: 0,
      };
    });
    return init;
  });

  const currentQuestion: Question = test.questions[currentIndex];
  const currentResp = responses[currentQuestion.id];

  // Countdown + per-question time tracking
  useEffect(() => {
    const timer = setInterval(() => {
      setRemainingSec((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
      setResponses((prev) => {
        const qId = test.questions[currentIndex]?.id;
        if (!qId) return prev;
        const cur = prev[qId];
        return {
          ...prev,
          [qId]: { ...cur, timeSpentSec: (cur?.timeSpentSec ?? 0) + 1 },
        };
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [currentIndex, test.questions]);

  // Auto-submit on timeout
  useEffect(() => {
    if (remainingSec === 0 && !submitting) {
      void handleConfirmSubmit();
    }
  }, [remainingSec]);

  const navigateTo = (idx: number) => {
    const target = test.questions[idx];
    if (!target) return;
    setResponses((prev) => {
      const next = { ...prev };
      // Finalize current question status if leaving
      const curId = currentQuestion.id;
      const curR = next[curId];
      if (curR && curR.status === "not_visited") {
        next[curId] = { ...curR, status: "not_answered" };
      }
      // Mark target visited
      const tgtR = next[target.id];
      if (tgtR && tgtR.status === "not_visited") {
        next[target.id] = { ...tgtR, status: "not_answered" };
      }
      return next;
    });
    setCurrentIndex(idx);
  };

  const setAnswer = (answer: string | string[] | null) => {
    const qId = currentQuestion.id;
    setResponses((prev) => {
      const cur = prev[qId];
      const hasAns = isResponseAnswered(answer);
      const isMarked = cur.status === "marked_review" || cur.status === "answered_marked";
      const nextStatus: PaletteStatus = isMarked
        ? hasAns
          ? "answered_marked"
          : "marked_review"
        : hasAns
          ? "answered"
          : "not_answered";
      return {
        ...prev,
        [qId]: { ...cur, answer, status: nextStatus },
      };
    });
  };

  const toggleMsqOption = (key: string) => {
    const existing = Array.isArray(currentResp.answer) ? currentResp.answer : [];
    const next = existing.includes(key)
      ? existing.filter((k) => k !== key)
      : [...existing, key].sort();
    setAnswer(next.length > 0 ? next : null);
  };

  const handleClear = () => {
    const qId = currentQuestion.id;
    setResponses((prev) => ({
      ...prev,
      [qId]: { ...prev[qId], answer: null, status: "not_answered" },
    }));
  };

  const handleMarkAndNext = () => {
    const qId = currentQuestion.id;
    setResponses((prev) => {
      const cur = prev[qId];
      const hasAns = isResponseAnswered(cur.answer);
      return {
        ...prev,
        [qId]: {
          ...cur,
          status: hasAns ? "answered_marked" : "marked_review",
        },
      };
    });
    if (currentIndex < test.questions.length - 1) {
      navigateTo(currentIndex + 1);
    }
  };

  const handleSaveAndNext = () => {
    const qId = currentQuestion.id;
    setResponses((prev) => {
      const cur = prev[qId];
      const hasAns = isResponseAnswered(cur.answer);
      return {
        ...prev,
        [qId]: {
          ...cur,
          status: hasAns ? "answered" : "not_answered",
        },
      };
    });
    if (currentIndex < test.questions.length - 1) {
      navigateTo(currentIndex + 1);
    }
  };

  const handleConfirmSubmit = async () => {
    setSubmitting(true);
    try {
      await onSubmit({
        testId: test.id,
        startedAt: startedAtRef.current,
        timeSpentSeconds: totalSec - remainingSec,
        responses,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const stats = useMemo(() => {
    let answered = 0;
    let notAnswered = 0;
    let notVisited = 0;
    let marked = 0;
    let answeredMarked = 0;
    for (const q of test.questions) {
      const st = responses[q.id]?.status ?? "not_visited";
      if (st === "answered") answered++;
      else if (st === "not_answered") notAnswered++;
      else if (st === "not_visited") notVisited++;
      else if (st === "marked_review") marked++;
      else if (st === "answered_marked") answeredMarked++;
    }
    return { answered, notAnswered, notVisited, marked, answeredMarked };
  }, [responses, test.questions]);

  const sections = useMemo(() => {
    if (test.kind !== "full") return [];
    const gaIdx = test.questions.findIndex((q) => q.section === "General Aptitude");
    const techIdx = test.questions.findIndex(
      (q) => q.section === "Technical & Engineering Mathematics"
    );
    return [
      { name: "General Aptitude (Q1–Q10)", startIdx: gaIdx >= 0 ? gaIdx : 0 },
      {
        name: "CS & Engg Mathematics (Q11–Q65)",
        startIdx: techIdx >= 0 ? techIdx : 10,
      },
    ];
  }, [test.kind, test.questions]);

  const paletteStyle = (st: PaletteStatus, isCurrent: boolean) => {
    const ring = isCurrent ? "ring-2 ring-slate-900 ring-offset-1" : "";
    switch (st) {
      case "answered":
        return `bg-emerald-600 text-white border-emerald-700 ${ring}`;
      case "not_answered":
        return `bg-rose-500 text-white border-rose-600 ${ring}`;
      case "marked_review":
        return `bg-violet-600 text-white border-violet-700 ${ring}`;
      case "answered_marked":
        return `bg-violet-700 text-white border-emerald-400 ring-2 ring-emerald-400 ${isCurrent ? "outline outline-2 outline-slate-900" : ""}`;
      default:
        return `bg-slate-100 text-slate-700 border-slate-300 ${ring}`;
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-slate-100">
      {/* Top Exam Bar */}
      <header className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-slate-900 px-4 py-2.5 text-white shadow">
        <div className="flex items-center gap-3">
          <span className="rounded bg-indigo-600 px-2 py-0.5 text-xs font-bold tracking-wide">
            GATE CS CBT
          </span>
          <div>
            <h1 className="text-sm font-bold leading-tight">{test.title}</h1>
            <p className="text-[11px] text-slate-300">
              {test.questions.length} Questions · {test.totalMarks} Marks
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={() => setShowCalc((v) => !v)}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              showCalc
                ? "bg-indigo-500 text-white"
                : "bg-slate-800 text-slate-200 hover:bg-slate-700"
            }`}
          >
            <Calculator className="h-3.5 w-3.5" /> Calculator
          </button>
          <button
            onClick={() => setShowPaperModal(true)}
            className="flex items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700"
          >
            <FileText className="h-3.5 w-3.5" /> Question Paper
          </button>
          <div
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-mono text-sm font-bold ${
              remainingSec < 600
                ? "bg-rose-600 text-white animate-pulse"
                : "bg-slate-800 text-emerald-300"
            }`}
          >
            <Clock className="h-4 w-4" />
            {formatClock(remainingSec)}
          </div>
          <button
            onClick={() => setShowSubmitModal(true)}
            className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white shadow hover:bg-emerald-500"
          >
            <Send className="h-3.5 w-3.5" /> Submit Test
          </button>
          <button
            onClick={() => setShowExitModal(true)}
            className="rounded-lg bg-slate-800 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-rose-700 hover:text-white"
            title="Exit without submitting"
          >
            Exit
          </button>
        </div>
      </header>

      {/* Section Tabs (Full-Length) */}
      {sections.length > 0 && (
        <div className="flex items-center gap-2 border-b border-slate-200 bg-white px-4 py-2">
          <span className="text-xs font-semibold text-slate-500">Sections:</span>
          {sections.map((sec) => {
            const active =
              sec.startIdx === 0
                ? currentQuestion.section === "General Aptitude"
                : currentQuestion.section === "Technical & Engineering Mathematics";
            return (
              <button
                key={sec.name}
                onClick={() => navigateTo(sec.startIdx)}
                className={`rounded-md px-3 py-1 text-xs font-semibold transition ${
                  active
                    ? "bg-indigo-600 text-white"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                {sec.name}
              </button>
            );
          })}
        </div>
      )}

      {/* Main Split Exam Layout */}
      <div className="mx-auto grid w-full max-w-[1440px] flex-1 grid-cols-1 gap-4 p-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        {/* Question Panel */}
        <div className="flex min-w-0 flex-col justify-between rounded-xl border border-slate-200 bg-white shadow-sm">
          <div>
            {/* Question Header */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-5 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-extrabold text-slate-900">
                  Question {currentQuestion.qNo} of {test.questions.length}
                </span>
                <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
                  {SUBJECT_META[currentQuestion.subject].short}
                </span>
                <span className="rounded-full bg-slate-200/70 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                  {currentQuestion.topic}
                </span>
                {currentQuestion.originBadge && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      currentQuestion.originBadge === "AI"
                        ? "bg-violet-100 text-violet-800"
                        : "bg-sky-100 text-sky-800"
                    }`}
                  >
                    {currentQuestion.originBadge}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 text-xs font-semibold">
                <span className="rounded bg-slate-800 px-2 py-0.5 text-white">
                  {currentQuestion.type}
                </span>
                <span className="rounded bg-emerald-100 px-2 py-0.5 text-emerald-800">
                  +{currentQuestion.marks} Mark{currentQuestion.marks > 1 ? "s" : ""}
                </span>
                <span className="rounded bg-rose-50 px-2 py-0.5 text-rose-700">
                  {currentQuestion.type === "MCQ"
                    ? `-${currentQuestion.marks === 1 ? "1/3" : "2/3"} Negative`
                    : "No Negative"}
                </span>
              </div>
            </div>

            {/* Question Body */}
            <div className="p-6">
              {currentQuestion.isWorkedExample && (
                <div className="mb-4 rounded-xl border border-sky-200 bg-sky-50/80 p-4 text-xs text-sky-950">
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <span className="rounded-full bg-sky-600 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white">
                      Worked Example · Unscored Study Card
                    </span>
                    <span className="text-[11px] font-semibold text-sky-700">
                      Study this solution before solving the matched &amp; unseen questions next
                    </span>
                  </div>
                  <p className="mt-2 whitespace-pre-line leading-relaxed text-slate-800">
                    {currentQuestion.detailedSolution || currentQuestion.explanation}
                  </p>
                  {currentQuestion.misconception && (
                    <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-[11px] text-amber-950">
                      <strong>Watch Out: </strong>
                      {currentQuestion.misconception}
                    </p>
                  )}
                </div>
              )}

              <p className="whitespace-pre-line text-[15px] leading-relaxed text-slate-900">
                {currentQuestion.prompt}
              </p>

              {currentQuestion.diagramSvg && (
                <div
                  className="mt-4 flex justify-center overflow-x-auto rounded-xl border border-slate-200 bg-slate-50 p-3 [&_svg]:h-auto [&_svg]:max-w-full"
                  dangerouslySetInnerHTML={{ __html: currentQuestion.diagramSvg }}
                />
              )}

              {currentQuestion.codeSnippet && (
                <pre className="mt-4 overflow-x-auto rounded-lg border border-slate-800 bg-slate-900 p-4 text-xs leading-relaxed text-emerald-300">
                  <code>{currentQuestion.codeSnippet}</code>
                </pre>
              )}

              {/* Answer Controls */}
              <div className="mt-6">
                {currentQuestion.type === "MCQ" && currentQuestion.options && (
                  <div className="space-y-2.5">
                    {currentQuestion.options.map((opt) => {
                      const selected = currentResp.answer === opt.key;
                      return (
                        <button
                          key={opt.key}
                          onClick={() => setAnswer(opt.key)}
                          className={`flex w-full items-start gap-3 rounded-xl border p-3.5 text-left transition ${
                            selected
                              ? "border-indigo-600 bg-indigo-50/80 ring-1 ring-indigo-600"
                              : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50"
                          }`}
                        >
                          <span
                            className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs font-bold ${
                              selected
                                ? "border-indigo-600 bg-indigo-600 text-white"
                                : "border-slate-300 bg-slate-50 text-slate-700"
                            }`}
                          >
                            {opt.key}
                          </span>
                          <span className="text-sm text-slate-800">{opt.text}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {currentQuestion.type === "MSQ" && currentQuestion.options && (
                  <div className="space-y-2.5">
                    <p className="mb-2 text-xs font-semibold text-amber-700">
                      Multiple Select Question (MSQ): Select ALL correct options.
                    </p>
                    {currentQuestion.options.map((opt) => {
                      const arr = Array.isArray(currentResp.answer) ? currentResp.answer : [];
                      const selected = arr.includes(opt.key);
                      return (
                        <button
                          key={opt.key}
                          onClick={() => toggleMsqOption(opt.key)}
                          className={`flex w-full items-start gap-3 rounded-xl border p-3.5 text-left transition ${
                            selected
                              ? "border-indigo-600 bg-indigo-50/80 ring-1 ring-indigo-600"
                              : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50"
                          }`}
                        >
                          <span
                            className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border text-xs font-bold ${
                              selected
                                ? "border-indigo-600 bg-indigo-600 text-white"
                                : "border-slate-300 bg-slate-50 text-slate-700"
                            }`}
                          >
                            {opt.key}
                          </span>
                          <span className="text-sm text-slate-800">{opt.text}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {currentQuestion.type === "NAT" && (
                  <div className="max-w-md rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <label className="mb-2 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                      Numerical Answer (NAT)
                    </label>
                    <input
                      type="text"
                      value={typeof currentResp.answer === "string" ? currentResp.answer : ""}
                      onChange={(e) => setAnswer(e.target.value)}
                      placeholder="Enter value (e.g., 42 or 16.67)"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-base font-semibold text-slate-900 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                    />
                    <div className="mt-3 grid grid-cols-4 gap-1.5">
                      {["7", "8", "9", "←", "4", "5", "6", "-", "1", "2", "3", ".", "0", "00", "C"].map(
                        (k) => (
                          <button
                            key={k}
                            onClick={() => {
                              const cur =
                                typeof currentResp.answer === "string" ? currentResp.answer : "";
                              if (k === "←") setAnswer(cur.slice(0, -1));
                              else if (k === "C") setAnswer("");
                              else setAnswer(cur + k);
                            }}
                            className="rounded border border-slate-300 bg-white py-1.5 font-mono text-xs font-semibold text-slate-800 hover:bg-slate-100"
                          >
                            {k}
                          </button>
                        )
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Bottom Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={handleMarkAndNext}
                className="flex items-center gap-1.5 rounded-lg border border-violet-300 bg-violet-50 px-3 py-2 text-xs font-semibold text-violet-800 hover:bg-violet-100"
              >
                <Bookmark className="h-3.5 w-3.5" /> Mark for Review & Next
              </button>
              <button
                onClick={handleClear}
                className="flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                <Eraser className="h-3.5 w-3.5" /> Clear Response
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                disabled={currentIndex === 0}
                onClick={() => navigateTo(currentIndex - 1)}
                className="flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" /> Previous
              </button>
              <button
                onClick={handleSaveAndNext}
                className="flex items-center gap-1 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-indigo-700"
              >
                {currentIndex === test.questions.length - 1 ? "Save Response" : "Save & Next"}
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Right Question Palette Sidebar */}
        <aside className="flex w-full flex-col rounded-xl border border-slate-200 bg-white p-4 shadow-sm lg:sticky lg:top-16 lg:self-start">
          <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500">
            Question Palette
          </h3>

          <div className="mb-4 grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-2.5 text-[11px] font-medium text-slate-700">
            <div className="flex items-center gap-1.5">
              <span className="h-3 w-3 rounded bg-emerald-600" />
              Answered ({stats.answered})
            </div>
            <div className="flex items-center gap-1.5">
              <span className="h-3 w-3 rounded bg-rose-500" />
              Not Answered ({stats.notAnswered})
            </div>
            <div className="flex items-center gap-1.5">
              <span className="h-3 w-3 rounded border border-slate-300 bg-slate-100" />
              Not Visited ({stats.notVisited})
            </div>
            <div className="flex items-center gap-1.5">
              <span className="h-3 w-3 rounded bg-violet-600" />
              Marked ({stats.marked})
            </div>
            <div className="col-span-2 flex items-center gap-1.5">
              <span className="h-3 w-3 rounded bg-violet-700 ring-2 ring-emerald-400" />
              Answered & Marked ({stats.answeredMarked})
            </div>
          </div>

          <div className="grid max-h-[420px] grid-cols-5 gap-2 overflow-y-auto pr-1">
            {test.questions.map((q, idx) => {
              const st = responses[q.id]?.status ?? "not_visited";
              return (
                <button
                  key={q.id}
                  onClick={() => navigateTo(idx)}
                  className={`rounded-md border py-2 text-xs font-bold transition ${paletteStyle(
                    st,
                    idx === currentIndex
                  )}`}
                >
                  {q.qNo}
                </button>
              );
            })}
          </div>
        </aside>
      </div>

      {showCalc && <ScientificCalculator onClose={() => setShowCalc(false)} />}

      {/* Question Paper Quick Modal */}
      {showPaperModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="flex max-h-[85vh] w-full max-w-3xl flex-col rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <h3 className="text-sm font-bold text-slate-900">
                Complete Question Paper — {test.title}
              </h3>
              <button
                onClick={() => setShowPaperModal(false)}
                className="rounded p-1 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="divide-y divide-slate-200 overflow-y-auto p-5">
              {test.questions.map((q, idx) => (
                <div key={q.id} className="py-3 first:pt-0">
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="font-bold text-indigo-700">
                      Q{q.qNo}. [{SUBJECT_META[q.subject].short} · {q.marks}M · {q.type}]
                    </span>
                    <button
                      onClick={() => {
                        setShowPaperModal(false);
                        navigateTo(idx);
                      }}
                      className="text-xs font-semibold text-indigo-600 hover:underline"
                    >
                      Jump to Q{q.qNo} →
                    </button>
                  </div>
                  <p className="text-sm text-slate-800">{q.prompt}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Submit Confirmation Modal */}
      {showSubmitModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <div className="mb-3 flex items-center gap-2 text-amber-600">
              <AlertTriangle className="h-5 w-5" />
              <h3 className="text-base font-bold text-slate-900">Submit Mock Test?</h3>
            </div>
            <p className="mb-4 text-xs text-slate-600">
              Once submitted, your answers will be evaluated using official GATE CS marking (+1/+2, -1/3 or -2/3 for MCQs).
            </p>
            <div className="mb-5 grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-3 text-xs">
              <div>
                Answered: <strong className="text-emerald-700">{stats.answered + stats.answeredMarked}</strong>
              </div>
              <div>
                Unattempted:{" "}
                <strong className="text-rose-600">
                  {test.questions.length - (stats.answered + stats.answeredMarked)}
                </strong>
              </div>
              <div>
                Marked for Review: <strong>{stats.marked + stats.answeredMarked}</strong>
              </div>
              <div>
                Time Left: <strong className="font-mono">{formatClock(remainingSec)}</strong>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setShowSubmitModal(false)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Resume Test
              </button>
              <button
                disabled={submitting}
                onClick={handleConfirmSubmit}
                className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                <CheckCircle2 className="h-4 w-4" />
                {submitting ? "Evaluating..." : "Confirm & Submit"}
              </button>
            </div>
          </div>
        </div>
      )}

      {showExitModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="exit-test-title"
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl"
          >
            <div className="mb-3 flex items-center gap-2 text-amber-600">
              <AlertTriangle className="h-5 w-5" />
              <h3 id="exit-test-title" className="text-base font-bold text-slate-900">
                Exit Mock Test?
              </h3>
            </div>
            <p className="mb-5 text-xs text-slate-600">
              Your answers have not been saved. Exiting now will discard this attempt.
            </p>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setShowExitModal(false)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Keep Taking Test
              </button>
              <button
                onClick={onExit}
                className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700"
              >
                Exit Test
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
