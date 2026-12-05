import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Award,
  BarChart3,
  BookMarked,
  BookOpen,
  ClipboardList,
  Cpu,
  Flame,
  History,
  LogIn,
  LogOut,
  Play,
  RotateCcw,
  Settings,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingUp,
  Trophy,
  User as UserIcon,
} from "lucide-react";
import { requiresAccountForTest } from "../shared/access";
import { SUBJECT_META, SUBJECT_ORDER, formatMarks } from "../shared/scoring";
import type {
  AuthUser,
  LlmSettings,
  MockTest,
  PortalDatabase,
  SubjectCode,
  TestAttempt,
  UserQuestionResponse,
} from "../shared/types";
import { AdminDashboard } from "./components/AdminDashboard";
import { AttemptReview } from "./components/AttemptReview";
import { AuthModal } from "./components/AuthModal";
import { ExamInterface } from "./components/ExamInterface";
import { FormulaCheatSheet } from "./components/FormulaCheatSheet";
import { GeneratorModal } from "./components/GeneratorModal";
import { LeaderboardModal } from "./components/LeaderboardModal";
import { MistakeVaultPanel } from "./components/MistakeVaultPanel";
import { ResetPasswordModal } from "./components/ResetPasswordModal";
import { ScoreSimulator } from "./components/ScoreSimulator";
import { ScoreTrendChart } from "./components/ScoreTrendChart";
import { SettingsModal } from "./components/SettingsModal";
import { SiteFooter } from "./components/SiteFooter";
import {
  fetchBootstrap,
  loadLlmSettings,
  logoutApi,
  sendHeartbeatApi,
  submitAttempt,
} from "./lib/api";

type Tab =
  | "dashboard"
  | "full"
  | "subjects"
  | "mistakes"
  | "formulas"
  | "history"
  | "admin";

function getOrCreateVisitorId(): string {
  const key = "gate_portal_visitor_id";
  let v = localStorage.getItem(key);
  if (!v) {
    v = `vis-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
    localStorage.setItem(key, v);
  }
  return v;
}

export function App() {
  const [db, setDb] = useState<PortalDatabase | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("dashboard");
  const [historyFilter, setHistoryFilter] = useState<"all" | "full" | "subject">("all");

  const [activeExamTest, setActiveExamTest] = useState<MockTest | null>(null);
  const [reviewAttempt, setReviewAttempt] = useState<TestAttempt | null>(null);

  const [llmSettings, setLlmSettings] = useState<LlmSettings>(() => loadLlmSettings());

  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [resetToken, setResetToken] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get("resetToken");
  });
  const [pendingGuestSave, setPendingGuestSave] = useState<{
    testId: string;
    startedAt: string;
    timeSpentSeconds: number;
    responses: Record<string, UserQuestionResponse>;
  } | null>(null);
  const [leaderboardTest, setLeaderboardTest] = useState<{ id: string; title: string } | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [generatorConfig, setGeneratorConfig] = useState<{
    open: boolean;
    kind: "full" | "subject";
    subject: SubjectCode;
  }>({ open: false, kind: "full", subject: "EM" });
  const sessionIdRef = useRef<string>(`sess-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
  const visitorIdRef = useRef<string>(getOrCreateVisitorId());

  useEffect(() => {
    fetchBootstrap()
      .then((data) => {
        setDb(data);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : "Failed to load portal");
      })
      .finally(() => setLoading(false));
  }, []);

  // Analytics heartbeat every 25s for real active-time tracking
  useEffect(() => {
    void sendHeartbeatApi({
      sessionId: sessionIdRef.current,
      visitorId: visitorIdRef.current,
      deltaSeconds: 5,
      activeTab: tab,
    });
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") {
        void sendHeartbeatApi({
          sessionId: sessionIdRef.current,
          visitorId: visitorIdRef.current,
          deltaSeconds: 25,
          activeTab: activeExamTest ? "exam" : tab,
        });
      }
    }, 25000);
    return () => clearInterval(timer);
  }, [tab, activeExamTest]);

  const fullTests = useMemo(
    () => (db?.tests ?? []).filter((t) => t.kind === "full" && t.category !== "mistake"),
    [db]
  );
  const subjectTests = useMemo(
    () => (db?.tests ?? []).filter((t) => t.kind === "subject" && t.category !== "nptel" && t.category !== "mistake"),
    [db]
  );

  const attemptByTestId = useMemo(() => {
    const map = new Map<string, TestAttempt[]>();
    for (const a of db?.attempts ?? []) {
      const list = map.get(a.testId) ?? [];
      list.push(a);
      map.set(a.testId, list);
    }
    return map;
  }, [db]);

  const kpis = useMemo(() => {
    const fullAttempts = (db?.attempts ?? []).filter((a) => a.kind === "full");
    if (fullAttempts.length === 0) {
      return { count: 0, best: 0, avg: 0, avgGa: 0, weakAvg: 0 };
    }
    const scores = fullAttempts.map((a) => a.summary.obtainedMarks);
    const best = Math.max(...scores);
    const avg = scores.reduce((s, v) => s + v, 0) / fullAttempts.length;
    const avgGa =
      fullAttempts.reduce((s, a) => s + a.summary.aptitudeMarks, 0) / fullAttempts.length;
    const weakAvg =
      fullAttempts.reduce((s, a) => {
        const w = a.summary.subjectBreakdown
          .filter((b) => ["EM", "CN", "COA", "DMS"].includes(b.subject))
          .reduce((acc, b) => acc + b.obtainedMarks, 0);
        return s + w;
      }, 0) / fullAttempts.length;
    return {
      count: fullAttempts.length,
      best,
      avg,
      avgGa,
      weakAvg,
    };
  }, [db]);

  const activeMistakeCount = useMemo(
    () => (db?.mistakes ?? []).filter((m) => m.status === "active").length,
    [db]
  );

  // Keep the repeated-pattern access rule consistent for every way a test can start.
  const launchTestProtected = (test: MockTest) => {
    if (!db?.user && requiresAccountForTest(test)) {
      setAuthNotice("Create a free account or sign in to unlock this subject's topic practice test.");
      setShowAuthModal(true);
      return;
    }
    setActiveExamTest(test);
  };

  const handleSubmitExam = async (payload: {
    testId: string;
    startedAt: string;
    timeSpentSeconds: number;
    responses: Record<string, UserQuestionResponse>;
  }) => {
    const res = await submitAttempt(payload);
    setDb(res.db);
    setActiveExamTest(null);
    setReviewAttempt(res.attempt);
    if (!res.db.user) {
      setPendingGuestSave(payload);
    } else {
      setPendingGuestSave(null);
    }
  };

  const handleStartTopicTest = (subj: SubjectCode) => {
    const found =
      db?.tests.find((t) => t.id === `topic-mock-${subj.toLowerCase()}`) ||
      db?.tests.find((t) => t.kind === "subject" && t.subject === subj);
    if (found) launchTestProtected(found);
  };

  const handleLogout = async () => {
    const res = await logoutApi();
    setDb(res.db);
    setReviewAttempt(null);
    setActiveExamTest(null);
    if (tab === "admin") setTab("dashboard");
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="text-center">
          <div className="mx-auto mb-3 h-10 w-10 animate-spin rounded-full border-4 border-indigo-200 border-t-indigo-600" />
          <p className="text-sm font-semibold text-slate-700">Loading GATE CS Mock Arena...</p>
        </div>
      </div>
    );
  }

  if (error || !db) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
        <div className="max-w-md rounded-2xl border border-rose-200 bg-white p-6 text-center shadow">
          <h2 className="text-base font-bold text-rose-700">Failed to Connect</h2>
          <p className="mt-1 text-xs text-slate-600">{error || "Database unavailable"}</p>
        </div>
      </div>
    );
  }

  // Active CBT Exam Mode (100% ad-free)
  if (activeExamTest) {
    return (
      <ExamInterface
        test={activeExamTest}
        onExit={() => setActiveExamTest(null)}
        onSubmit={handleSubmitExam}
      />
    );
  }

  // Post-Test Review Mode
  if (reviewAttempt) {
    const matchingTest = db.tests.find((t) => t.id === reviewAttempt.testId);
    if (matchingTest) {
      return (
        <div className="min-h-screen bg-slate-50">
          <AttemptReview
            attempt={reviewAttempt}
            test={matchingTest}
            currentUserId={db.user?.id}
            llmSettings={llmSettings}
            onBack={() => {
              setReviewAttempt(null);
              setPendingGuestSave(null);
            }}
            onRetake={(t) => {
              setReviewAttempt(null);
              setPendingGuestSave(null);
              launchTestProtected(t);
            }}
            onSaveGuestAttempt={() => setShowAuthModal(true)}
          />
        </div>
      );
    }
  }

  const completedFullTests = fullTests.filter(
    (t) => (attemptByTestId.get(t.id)?.length ?? 0) > 0
  );
  const readyFullTests = fullTests.filter(
    (t) => (attemptByTestId.get(t.id)?.length ?? 0) === 0
  );

  const filteredHistory = [...db.attempts]
    .filter((a) => (historyFilter === "all" ? true : a.kind === historyFilter))
    .sort((a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime());

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
              <Cpu className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-extrabold tracking-tight text-slate-900">
                GATE CS Mock Arena
              </h1>
              <p className="text-[11px] font-medium text-slate-500">
                65-Q CBT · Subject Practice · AI Mocks · Mistake Review
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => {
                if (!db.user) {
                  setShowAuthModal(true);
                  return;
                }
                setGeneratorConfig({ open: true, kind: "full", subject: "EM" });
              }}
              className="flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-indigo-700"
            >
              <Sparkles className="h-3.5 w-3.5" /> Generate AI Mock
            </button>

            <button
              onClick={() => setShowSettings(true)}
              className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              title="AI & Custom API Settings"
            >
              <Settings className="h-3.5 w-3.5" /> Settings
            </button>

            {db.user ? (
              <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs">
                <UserIcon className="h-3.5 w-3.5 text-indigo-600" />
                <span className="font-bold text-slate-900">@{db.user.username}</span>
                {db.user.role === "admin" && (
                  <span className="rounded bg-indigo-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                    ADMIN
                  </span>
                )}
                <button
                  onClick={handleLogout}
                  className="ml-1 flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-semibold text-slate-500 hover:bg-slate-200 hover:text-rose-600"
                  title="Sign Out"
                >
                  <LogOut className="h-3.5 w-3.5" /> Sign Out
                </button>
              </div>
            ) : (
              <button
                onClick={() => setShowAuthModal(true)}
                className="flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-indigo-700"
              >
                <LogIn className="h-3.5 w-3.5" /> Sign In / Register
              </button>
            )}
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="mx-auto flex max-w-7xl flex-wrap gap-1 px-4 sm:px-6">
          {[
            { id: "dashboard", label: "Overview & Analytics", icon: BarChart3 },
            {
              id: "full",
              label: `Full-Length Mocks (${fullTests.length})`,
              icon: ClipboardList,
            },
            {
              id: "subjects",
              label: `Subject Practice (${subjectTests.length})`,
              icon: BookOpen,
            },
            {
              id: "mistakes",
              label: `Mistake Mock (${activeMistakeCount})`,
              icon: AlertTriangle,
            },
            {
              id: "formulas",
              label: "Formula Cheat Sheet",
              icon: BookMarked,
            },
            {
              id: "history",
              label: `History (${db.attempts.length})`,
              icon: History,
            },
            ...(db.user?.role === "admin"
              ? [{ id: "admin", label: "Admin & Brand Stats", icon: ShieldCheck }]
              : []),
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id as Tab)}
                className={`flex items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-2.5 text-xs font-bold transition ${
                  active
                    ? "border-indigo-600 text-indigo-700"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-4 py-6 sm:px-6">
        {tab === "dashboard" && (
          <>
            {!db.user && (
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-indigo-200 bg-gradient-to-r from-indigo-600 to-sky-600 p-6 text-white shadow">
                <div className="max-w-3xl">
                  <h2 className="text-lg font-extrabold">
                    Practice GATE CS Full Mocks, Subject Drills &amp; Formula Guides
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-indigo-100">
                    Start with our free 12-question Aptitude Diagnostic, Engineering Maths Formula Cheat Sheet, Full-Length Mocks &amp; Subject Mastery Series immediately. Create a free account anytime to unlock all 10 subject topic packs, Mistake Transfer Mocks, Personalized Cheat Sheets &amp; live leaderboard ranks.
                  </p>
                </div>
                <button
                  onClick={() => setShowAuthModal(true)}
                  className="rounded-xl bg-white px-5 py-2.5 text-xs font-extrabold text-indigo-700 shadow hover:bg-indigo-50"
                >
                  Sign In / Join Free →
                </button>
              </div>
            )}

            {/* KPI Row */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                  Full Mocks Completed
                  <ClipboardList className="h-4 w-4 text-indigo-500" />
                </div>
                <div className="mt-2 text-2xl font-extrabold text-slate-900">{kpis.count}</div>
                <div className="mt-0.5 text-[11px] text-slate-500">
                  {kpis.count > 0 ? `${kpis.count} full mocks tracked` : "Attempt your 1st mock"}
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                  Best Mock Score
                  <Award className="h-4 w-4 text-sky-500" />
                </div>
                <div className="mt-2 text-2xl font-extrabold text-sky-700">
                  {formatMarks(kpis.best)}{" "}
                  <span className="text-xs font-medium text-slate-400">/ 100</span>
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500">
                  {kpis.count > 0 ? "Personal best" : "No attempts yet"}
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                  Overall Average
                  <TrendingUp className="h-4 w-4 text-indigo-500" />
                </div>
                <div className="mt-2 text-2xl font-extrabold text-slate-900">
                  {formatMarks(kpis.avg)}{" "}
                  <span className="text-xs font-medium text-slate-400">/ 100</span>
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500">Across full-length mocks</div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                  Aptitude Avg
                  <Target className="h-4 w-4 text-emerald-500" />
                </div>
                <div className="mt-2 text-2xl font-extrabold text-emerald-700">
                  {formatMarks(kpis.avgGa)}{" "}
                  <span className="text-xs font-medium text-slate-400">/ 15</span>
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500">General Aptitude section</div>
              </div>

              <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-4 shadow-sm">
                <div className="flex items-center justify-between text-xs font-semibold text-rose-700">
                  Active Mistakes
                  <AlertTriangle className="h-4 w-4 text-rose-600" />
                </div>
                <div className="mt-2 text-2xl font-extrabold text-rose-800">
                  {activeMistakeCount}
                </div>
                <div className="mt-0.5 text-[11px] font-medium text-rose-700">
                  <button
                    onClick={() => setTab("mistakes")}
                    className="underline hover:text-rose-900"
                  >
                    Turn mistakes into a mock →
                  </button>
                </div>
              </div>
            </div>

            {kpis.count > 0 && (
              <>
                <ScoreTrendChart
                  attempts={db.attempts}
                  onSelectAttempt={(a) => setReviewAttempt(a)}
                />
                <ScoreSimulator
                  avgTotal={kpis.avg}
                  avgGa={kpis.avgGa}
                  avgWeak={kpis.weakAvg}
                  onStartGapDrill={handleStartTopicTest}
                />
              </>
            )}

            {/* Quick Launch */}
            <div className="rounded-2xl border border-indigo-200 bg-gradient-to-r from-indigo-50 via-white to-sky-50 p-5 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900">
                    Next Steps: Full Mocks, Subject Practice & Mistake Review
                  </h3>
                  <p className="mt-1 text-xs text-slate-600">
                    Attempt a generated 65-question mock, practice a subject, or review your active mistakes.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {readyFullTests[0] && (
                    <button
                      onClick={() => launchTestProtected(readyFullTests[0])}
                      className="flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white shadow hover:bg-indigo-700"
                    >
                      <Play className="h-3.5 w-3.5" /> Start{" "}
                      {readyFullTests[0].title.replace(" (Ready to Attempt)", "")}
                    </button>
                  )}
                  <button
                    onClick={() => setTab("subjects")}
                    className="rounded-xl border border-indigo-200 bg-white px-4 py-2.5 text-xs font-bold text-indigo-700 hover:bg-indigo-50"
                  >
                    Subject Practice
                  </button>
                </div>
              </div>
            </div>

            {/* Clean Non-Intrusive Brand Sponsor Placement (Never shown during live exams) */}
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-gradient-to-r from-slate-50 via-white to-indigo-50/60 px-6 py-4 shadow-sm">
              <div className="max-w-2xl space-y-1">
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-indigo-100 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-indigo-700">
                    Sponsored Placement
                  </span>
                  <span className="text-[11px] font-semibold text-slate-500">
                    100% Ad-Free Inside Live CBT Exams
                  </span>
                </div>
                <p className="text-xs font-semibold text-slate-800">
                  Reach focused GATE CS, Data Science &amp; Engineering learners on Overview, Post-Test Insights &amp; Study Guides.
                </p>
              </div>
              <a
                href="#footer-contact"
                className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-white px-4 py-2 text-xs font-bold text-indigo-700 shadow-sm transition hover:border-indigo-300 hover:bg-indigo-50"
              >
                Partner With Us →
              </a>
            </div>
          </>
        )}

        {tab === "full" && (
          <div className="space-y-8">
            {/* Fresh / Ready Full Mocks */}
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-extrabold text-slate-900">
                    Available Full-Length Mocks (65 Qs · 100 Marks)
                  </h2>
                  <p className="text-xs text-slate-500">
                    Attempt 3-hour GATE CS papers and compete on the live mock leaderboard
                  </p>
                </div>
                <button
                  onClick={() => {
                    if (!db.user) {
                      setShowAuthModal(true);
                      return;
                    }
                    setGeneratorConfig({ open: true, kind: "full", subject: "EM" });
                  }}
                  className="flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-indigo-700"
                >
                  <Sparkles className="h-3.5 w-3.5" /> New 65-Q AI Full Mock
                </button>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                {readyFullTests.map((t) => (
                  <div
                    key={t.id}
                    className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-indigo-300"
                  >
                    <div>
                      <div className="mb-2 flex items-center justify-between">
                        <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                          Ready to Attempt
                        </span>
                        <button
                          onClick={() => setLeaderboardTest({ id: t.id, title: t.title })}
                          className="flex items-center gap-1 text-[11px] font-bold text-amber-700 hover:underline"
                        >
                          <Trophy className="h-3 w-3" /> Leaderboard
                        </button>
                      </div>
                      <h3 className="text-sm font-extrabold text-slate-900">{t.title}</h3>
                      <p className="mt-1 text-xs text-slate-500">
                        {t.source === "imported"
                          ? t.subtitle.replace(/\s*·\s*Completed\s*$/i, " · Practice Paper")
                          : t.subtitle}
                      </p>
                    </div>

                    <div className="mt-4 flex items-center gap-2">
                      <button
                        onClick={() => launchTestProtected(t)}
                        className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-indigo-600 py-2.5 text-xs font-bold text-white hover:bg-indigo-700"
                      >
                        <Play className="h-3.5 w-3.5" /> Start 180-Min Mock
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Completed Full Mocks (shown when user has completed mocks) */}
            {completedFullTests.length > 0 && (
              <section className="space-y-3">
                <div>
                  <h2 className="text-base font-extrabold text-slate-900">
                    Completed Full-Length Mocks ({completedFullTests.length})
                  </h2>
                  <p className="text-xs text-slate-500">
                    Your completed full-length mock tests with live rank — inspect detailed solutions or retake fresh
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {completedFullTests.map((t) => {
                    const attempts = attemptByTestId.get(t.id) ?? [];
                    const latest = attempts[attempts.length - 1];
                    const score = latest?.summary.obtainedMarks ?? 0;
                    const rk = db.ranksByTestId[t.id];
                    const bandBadge =
                      score >= 52
                        ? "bg-sky-100 text-sky-800"
                        : score <= 35
                          ? "bg-amber-100 text-amber-800"
                          : "bg-indigo-100 text-indigo-800";

                    const weakMarks = latest
                      ? latest.summary.subjectBreakdown
                          .filter((b) => ["EM", "CN", "COA", "DMS"].includes(b.subject))
                          .reduce((s, b) => s + b.obtainedMarks, 0)
                      : 0;

                    return (
                      <div
                        key={t.id}
                        className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
                      >
                        <div>
                          <div className="mb-2 flex items-center justify-between gap-2">
                            <span className={`rounded-full px-2.5 py-0.5 text-xs font-extrabold ${bandBadge}`}>
                              Score: {formatMarks(score)} / 100
                            </span>
                            <button
                              onClick={() => setLeaderboardTest({ id: t.id, title: t.title })}
                              className="flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-800 hover:bg-amber-100"
                            >
                              <Trophy className="h-3 w-3" />
                              {rk ? `Rank #${rk.rank}/${rk.totalUsers}` : "Leaderboard"}
                            </button>
                          </div>
                          <h3 className="text-sm font-bold text-slate-900">{t.title}</h3>
                          {latest && (
                            <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-2.5 text-[11px]">
                              <div>
                                <div className="text-slate-400">Aptitude</div>
                                <div className="font-bold text-slate-800">
                                  {formatMarks(latest.summary.aptitudeMarks)} / 15
                                </div>
                              </div>
                              <div>
                                <div className="text-slate-400">EM/CN/COA/DMS</div>
                                <div className="font-bold text-rose-700">
                                  {formatMarks(weakMarks)} / 31
                                </div>
                              </div>
                              <div>
                                <div className="text-slate-400">Accuracy</div>
                                <div className="font-bold text-emerald-700">
                                  {latest.summary.accuracy}%
                                </div>
                              </div>
                            </div>
                          )}
                        </div>

                        <div className="mt-4 flex items-center gap-2">
                          {latest && (
                            <button
                              onClick={() => setReviewAttempt(latest)}
                              className="flex-1 rounded-xl border border-indigo-200 bg-indigo-50 py-2 text-xs font-bold text-indigo-700 hover:bg-indigo-100"
                            >
                              Inspect Solutions
                            </button>
                          )}
                          <button
                            onClick={() => launchTestProtected(t)}
                            className="flex items-center justify-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            <RotateCcw className="h-3.5 w-3.5" /> Retake
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </div>
        )}

        {tab === "subjects" && (
          <div className="space-y-8">
            {/* Core topic practice tests */}
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <Flame className="h-5 w-5 text-amber-600" />
                    <h2 className="text-base font-extrabold text-slate-900">
                      Core Topic Practice Tests
                    </h2>
                  </div>
                  <p className="text-xs text-slate-500">
                    Try General Aptitude without an account. Sign in or create a free account to unlock the other 10 subjects.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => setTab("formulas")}
                    className="flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-bold text-amber-800 hover:bg-amber-100"
                  >
                    <BookMarked className="h-3.5 w-3.5" /> Open Formula Cheat Sheet
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {SUBJECT_ORDER.flatMap((code) => {
                  const repeated = subjectTests.filter(
                    (t) => t.subject === code && t.id.startsWith("topic-mock-")
                  );
                  return repeated.map((t) => {
                    const meta = SUBJECT_META[code];
                    const attempts = attemptByTestId.get(t.id) ?? [];
                    const latest = attempts[attempts.length - 1];
                    const rk = db.ranksByTestId[t.id];
                    const isPriority = meta.group === "weak_target";
                    const requiresAccount = !db.user && requiresAccountForTest(t);

                    return (
                      <div
                        key={t.id}
                        className={`flex flex-col justify-between rounded-2xl border bg-white p-5 shadow-sm ${
                          isPriority ? "border-amber-300 ring-1 ring-amber-100" : "border-slate-200"
                        }`}
                      >
                        <div>
                          <div className="mb-2 flex items-center justify-between gap-2">
                            <span
                              className={`flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                                isPriority
                                  ? "bg-rose-100 text-rose-800"
                                  : "bg-amber-100 text-amber-800"
                              }`}
                            >
                              <Flame className="h-3 w-3" />
                              {isPriority ? "Gap Priority · Topics" : "Topic Practice"}
                            </span>
                            {requiresAccount && (
                              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
                                Free account required
                              </span>
                            )}
                          </div>
                          <h3 className="text-sm font-extrabold text-slate-900">{t.title}</h3>
                          <p className="mt-1 text-xs text-slate-500">{t.subtitle}</p>
                          <div className="mt-2 flex items-center justify-between text-xs">
                            {latest ? (
                              <span className="font-semibold text-indigo-700">
                                Score: {formatMarks(latest.summary.obtainedMarks)} /{" "}
                                {latest.summary.totalMarks}
                              </span>
                            ) : (
                              <span className="text-slate-400">Not attempted yet</span>
                            )}
                            <button
                              onClick={() => setLeaderboardTest({ id: t.id, title: t.title })}
                              className="flex items-center gap-1 font-bold text-amber-700 hover:underline"
                            >
                              <Trophy className="h-3 w-3" />
                              {rk ? `#${rk.rank}/${rk.totalUsers}` : "Ranks"}
                            </button>
                          </div>
                        </div>

                        <div className="mt-4 flex items-center gap-2">
                          <button
                            onClick={() => launchTestProtected(t)}
                            className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold text-white ${
                              requiresAccount
                                ? "bg-indigo-600 hover:bg-indigo-700"
                                : "bg-slate-900 hover:bg-indigo-600"
                            }`}
                          >
                            {requiresAccount ? (
                              <>
                                Sign in to unlock
                              </>
                            ) : (
                              <>
                                <Play className="h-3.5 w-3.5" /> Start Topic Test
                              </>
                            )}
                          </button>
                          {latest && (
                            <button
                              onClick={() => setReviewAttempt(latest)}
                              className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                              Review
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  });
                })}
              </div>
            </section>

            {/* Section 2: Subject Mastery & Custom AI Drills */}
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-extrabold text-slate-900">
                    Subject Mastery & AI-Generated Drills
                  </h2>
                  <p className="text-xs text-slate-500">
                    15-question comprehensive subject tests plus custom generated drills
                  </p>
                </div>
                <button
                  onClick={() => {
                    if (!db.user) {
                      setShowAuthModal(true);
                      return;
                    }
                    setGeneratorConfig({ open: true, kind: "subject", subject: "EM" });
                  }}
                  className="flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-indigo-700"
                >
                  <Sparkles className="h-3.5 w-3.5" /> Generate Custom Subject Mock
                </button>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {SUBJECT_ORDER.flatMap((code) => {
                  const matching = subjectTests.filter(
                    (t) => t.subject === code && !t.id.startsWith("topic-mock-")
                  );
                  return matching.map((t) => {
                    const meta = SUBJECT_META[code];
                    const attempts = attemptByTestId.get(t.id) ?? [];
                    const latest = attempts[attempts.length - 1];
                    const rk = db.ranksByTestId[t.id];
                    const isPriority = meta.group === "weak_target";

                    return (
                      <div
                        key={t.id}
                        className={`flex flex-col justify-between rounded-2xl border bg-white p-5 shadow-sm ${
                          isPriority ? "border-rose-200 ring-1 ring-rose-100" : "border-slate-200"
                        }`}
                      >
                        <div>
                          <div className="mb-2 flex items-center justify-between">
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                                isPriority
                                  ? "bg-rose-100 text-rose-800"
                                  : meta.group === "aptitude"
                                    ? "bg-indigo-100 text-indigo-800"
                                    : "bg-emerald-100 text-emerald-800"
                              }`}
                            >
                              {isPriority
                                ? "Priority Gap Drill"
                                : meta.group === "aptitude"
                                  ? "Aptitude (15M weight)"
                                  : "Strong Core Subject"}
                            </span>
                            <button
                              onClick={() => setLeaderboardTest({ id: t.id, title: t.title })}
                              className="flex items-center gap-1 text-[11px] font-bold text-amber-700 hover:underline"
                            >
                              <Trophy className="h-3 w-3" />
                              {rk ? `#${rk.rank}/${rk.totalUsers}` : "Ranks"}
                            </button>
                          </div>
                          <h3 className="text-sm font-extrabold text-slate-900">{t.title}</h3>
                          <p className="mt-1 text-xs text-slate-500">{t.subtitle}</p>
                          {latest && (
                            <div className="mt-2 text-xs font-semibold text-indigo-700">
                              Latest Score: {formatMarks(latest.summary.obtainedMarks)} /{" "}
                              {latest.summary.totalMarks} ({latest.summary.accuracy}%)
                            </div>
                          )}
                        </div>

                        <div className="mt-4 flex items-center gap-2">
                          <button
                            onClick={() => launchTestProtected(t)}
                            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-900 py-2 text-xs font-bold text-white hover:bg-indigo-600"
                          >
                            <Play className="h-3.5 w-3.5" /> Start Drill
                          </button>
                          <button
                            onClick={() => {
                              if (!db.user) {
                                setShowAuthModal(true);
                                return;
                              }
                              setGeneratorConfig({ open: true, kind: "subject", subject: code });
                            }}
                            title="Generate fresh AI questions for this subject"
                            className="rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-bold text-indigo-700 hover:bg-indigo-100"
                          >
                            <Sparkles className="h-3.5 w-3.5" />
                          </button>
                          {latest && (
                            <button
                              onClick={() => setReviewAttempt(latest)}
                              className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                              Review
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  });
                })}
              </div>
            </section>
          </div>
        )}

        {tab === "mistakes" && (
          <MistakeVaultPanel
            user={db.user}
            mistakes={db.mistakes}
            llmSettings={llmSettings}
            onRequireLogin={() => setShowAuthModal(true)}
            onStartTest={(test, nextDb) => {
              setDb(nextDb);
              setActiveExamTest(test);
            }}
          />
        )}

        {tab === "formulas" && (
          <FormulaCheatSheet
            user={db.user}
            mistakes={db.mistakes}
            llmSettings={llmSettings}
            onStartTopicTest={handleStartTopicTest}
            onGoToMistakeMock={() => setTab("mistakes")}
            onRequireLogin={() => setShowAuthModal(true)}
          />
        )}

        {tab === "history" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-extrabold text-slate-900">
                All Mock Test Attempts
              </h2>
              <div className="flex gap-1.5">
                {(["all", "full", "subject"] as const).map((f) => (
                  <button
                    key={f}
                    onClick={() => setHistoryFilter(f)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize ${
                      historyFilter === f
                        ? "bg-slate-900 text-white"
                        : "border border-slate-200 bg-white text-slate-700"
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Test</th>
                      <th className="px-4 py-3">Category</th>
                      <th className="px-4 py-3">Rank</th>
                      <th className="px-4 py-3">Aptitude</th>
                      <th className="px-4 py-3">Accuracy</th>
                      <th className="px-4 py-3 text-right">Score</th>
                      <th className="px-4 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredHistory.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                          {db.user
                            ? "No test attempts yet. Launch a Full Mock or Subject Drill!"
                            : "Sign in to view and save your mock test history."}
                        </td>
                      </tr>
                    ) : (
                      filteredHistory.map((a) => (
                        <tr key={a.id} className="hover:bg-slate-50">
                          <td className="px-4 py-3 font-semibold text-slate-900">
                            {a.testTitle}
                            <div className="text-[11px] font-normal text-slate-400">
                              {new Date(a.submittedAt).toLocaleDateString()}
                            </div>
                          </td>
                          <td className="px-4 py-3 capitalize">{a.category || a.kind}</td>
                          <td className="px-4 py-3">
                            <button
                              onClick={() =>
                                setLeaderboardTest({ id: a.testId, title: a.testTitle })
                              }
                              className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 font-bold text-amber-800 hover:bg-amber-100"
                            >
                              <Trophy className="h-3 w-3" />
                              {a.rank ? `#${a.rank}/${a.totalAttemptedUsers}` : "Rank"}
                            </button>
                          </td>
                          <td className="px-4 py-3 font-mono">
                            {a.kind === "full"
                              ? `${formatMarks(a.summary.aptitudeMarks)} / 15`
                              : "—"}
                          </td>
                          <td className="px-4 py-3">{a.summary.accuracy}%</td>
                          <td className="px-4 py-3 text-right font-mono font-extrabold text-indigo-700">
                            {formatMarks(a.summary.obtainedMarks)} / {a.summary.totalMarks}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              onClick={() => setReviewAttempt(a)}
                              className="rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-700 hover:bg-indigo-100"
                            >
                              Review
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {tab === "admin" && db.user?.role === "admin" && (
          <AdminDashboard
            user={db.user}
            onPasswordChanged={(updatedUser: AuthUser) =>
              setDb((prev) => (prev ? { ...prev, user: updatedUser } : prev))
            }
          />
        )}
      </main>

      <SiteFooter
        onNavigateTab={(target) => {
          setTab(target);
          window.scrollTo({ top: 0, behavior: "smooth" });
        }}
      />

      {showAuthModal && (
        <AuthModal
          initialNotice={authNotice}
          onClose={() => {
            setShowAuthModal(false);
            setAuthNotice(null);
          }}
          onOpenResetToken={(tok) => {
            setShowAuthModal(false);
            setResetToken(tok);
          }}
          onSuccess={async (_user, nextDb) => {
            setShowAuthModal(false);
            setAuthNotice(null);
            if (pendingGuestSave) {
              try {
                const saved = await submitAttempt(pendingGuestSave);
                setDb(saved.db);
                setReviewAttempt(saved.attempt);
                setPendingGuestSave(null);
                return;
              } catch {
                // fallback to nextDb
              }
            }
            setDb(nextDb);
          }}
        />
      )}

      {resetToken && (
        <ResetPasswordModal
          token={resetToken}
          onClose={() => {
            setResetToken(null);
            window.history.replaceState({}, "", window.location.pathname);
          }}
          onResetComplete={(msg) => {
            setResetToken(null);
            window.history.replaceState({}, "", window.location.pathname);
            setAuthNotice(msg);
            setShowAuthModal(true);
          }}
        />
      )}

      {leaderboardTest && (
        <LeaderboardModal
          testId={leaderboardTest.id}
          testTitle={leaderboardTest.title}
          currentUserId={db.user?.id}
          onClose={() => setLeaderboardTest(null)}
        />
      )}

      {generatorConfig.open && (
        <GeneratorModal
          initialKind={generatorConfig.kind}
          initialSubject={generatorConfig.subject}
          llmSettings={llmSettings}
          onClose={() => setGeneratorConfig((p) => ({ ...p, open: false }))}
          onCreated={(test, nextDb, startImmediately) => {
            setDb(nextDb);
            setGeneratorConfig((p) => ({ ...p, open: false }));
            if (startImmediately) {
              setActiveExamTest(test);
            } else {
              setTab(test.kind === "full" ? "full" : "subjects");
            }
          }}
        />
      )}

      {showSettings && (
        <SettingsModal
          settings={llmSettings}
          isAdmin={db.user?.role === "admin"}
          onSave={setLlmSettings}
          onResetDb={(nextDb) => {
            setDb(nextDb);
            setReviewAttempt(null);
            setActiveExamTest(null);
          }}
          onClose={() => setShowSettings(false)}
        />
      )}
    </div>
  );
}

export default App;
