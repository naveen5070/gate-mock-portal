import type {
  AdminAnalytics,
  AuthUser,
  LeaderboardEntry,
  LlmSettings,
  MockTest,
  PortalDatabase,
  SubjectCode,
  TestAttempt,
  UserQuestionResponse,
} from "../../shared/types";
import type { FormulaEntry } from "../../shared/formulaSheet";

const LLM_STORAGE_KEY = "gate_portal_llm_settings_v1";

export const DEFAULT_LLM_SETTINGS: LlmSettings = {
  provider: "gemini",
  apiKey: "",
  model: "gemini-3.5-flash-lite",
  baseUrl: "",
};

export function loadLlmSettings(): LlmSettings {
  try {
    const raw = localStorage.getItem(LLM_STORAGE_KEY);
    if (!raw) return DEFAULT_LLM_SETTINGS;
    return { ...DEFAULT_LLM_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_LLM_SETTINGS;
  }
}
export function saveLlmSettings(settings: LlmSettings): void {
  localStorage.setItem(LLM_STORAGE_KEY, JSON.stringify(settings));
}

export async function fetchBootstrap(): Promise<PortalDatabase> {
  const res = await fetch("/api/bootstrap", { credentials: "include" });
  if (!res.ok) throw new Error("Failed to load GATE Mock Portal data");
  return res.json();
}

export async function fetchFormulaCheatSheet(): Promise<FormulaEntry[]> {
  const res = await fetch("/api/formula-cheat-sheet", { credentials: "include" });
  if (!res.ok) throw new Error("Failed to load formula cheat sheet");
  return res.json();
}

export async function fetchLlmStatus(): Promise<{
  defaultProvider: string;
  defaultModel: string;
}> {
  const res = await fetch("/api/llm-status", { credentials: "include" });
  if (!res.ok) {
    return { defaultProvider: "gemini", defaultModel: "gemini-3.5-flash-lite" };
  }
  return res.json();
}

export async function loginApi(payload: {
  username: string;
  password: string;
}): Promise<{ user: AuthUser; db: PortalDatabase }> {
  const res = await fetch("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Login failed");
  }
  return res.json();
}

export async function registerApi(payload: {
  username: string;
  displayName: string;
  password: string;
  recoveryEmail?: string;
}): Promise<{ user: AuthUser; db: PortalDatabase }> {
  const res = await fetch("/api/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Registration failed");
  }
  return res.json();
}

export async function forgotPasswordApi(payload: {
  email: string;
}): Promise<{ ok: boolean; emailSent: boolean; localResetUrl?: string; message: string }> {
  const res = await fetch("/api/auth/forgot-password", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Could not send reset link");
  }
  return res.json();
}

export async function verifyResetTokenApi(
  token: string
): Promise<{ valid: boolean; username?: string }> {
  const res = await fetch(`/api/auth/reset-password/verify?token=${encodeURIComponent(token)}`, {
    credentials: "include",
  });
  if (!res.ok) return { valid: false };
  return res.json();
}

export async function confirmResetPasswordApi(payload: {
  token: string;
  newPassword: string;
}): Promise<{ ok: boolean; username: string; message: string }> {
  const res = await fetch("/api/auth/reset-password/confirm", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Password reset failed");
  }
  return res.json();
}

export async function forgotUsernameApi(payload: {
  email: string;
}): Promise<{ ok: boolean; emailSent: boolean; usernames?: string[]; message: string }> {
  const res = await fetch("/api/auth/forgot-username", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Could not recover username");
  }
  return res.json();
}

export async function submitFeedbackApi(payload: {
  category: "feedback" | "brand_collab" | "bug";
  name: string;
  email: string;
  message: string;
}): Promise<void> {
  const res = await fetch("/api/feedback", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Failed to send message");
  }
}

export async function adminResetUserPasswordApi(payload: {
  username: string;
  newPassword: string;
}): Promise<void> {
  const res = await fetch("/api/admin/reset-user-password", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Failed to reset user password");
  }
}

export interface PersonalizedCheatSheetResponse {
  summary: string;
  items: {
    subject: SubjectCode;
    topic: string;
    formulaOrRule: string;
    whyYouMissedIt: string;
    stepByStepChecklist: string;
  }[];
}

export async function generatePersonalizedCheatSheetApi(payload: {
  llmSettings?: LlmSettings;
}): Promise<PersonalizedCheatSheetResponse> {
  const res = await fetch("/api/mistakes/cheat-sheet", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Failed to generate personalized cheat sheet");
  }
  return res.json();
}

export async function logoutApi(): Promise<{ db: PortalDatabase }> {
  const res = await fetch("/api/auth/logout", {
    method: "POST",
    credentials: "include",
  });
  if (!res.ok) throw new Error("Logout failed");
  return res.json();
}

export async function changePasswordApi(payload: {
  currentPassword: string;
  newPassword: string;
}): Promise<{ user: AuthUser }> {
  const res = await fetch("/api/auth/change-password", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Password change failed");
  }
  return res.json();
}

export async function sendHeartbeatApi(payload: {
  sessionId: string;
  visitorId: string;
  deltaSeconds: number;
  activeTab?: string;
}): Promise<void> {
  await fetch("/api/analytics/heartbeat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(payload),
  }).catch(() => {});
}

export async function fetchLeaderboardApi(
  testId: string
): Promise<{ testId: string; entries: LeaderboardEntry[] }> {
  const res = await fetch(`/api/leaderboard/${encodeURIComponent(testId)}`, {
    credentials: "include",
  });
  if (!res.ok) throw new Error("Failed to load leaderboard");
  return res.json();
}

export async function fetchAdminAnalyticsApi(): Promise<AdminAnalytics> {
  const res = await fetch("/api/admin/analytics", { credentials: "include" });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Failed to load admin analytics");
  }
  return res.json();
}

export async function submitAttempt(payload: {
  testId: string;
  startedAt: string;
  timeSpentSeconds: number;
  responses: Record<string, UserQuestionResponse>;
}): Promise<{ attempt: TestAttempt; db: PortalDatabase }> {
  const res = await fetch("/api/attempts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Failed to submit test");
  }
  return res.json();
}

export async function generateMistakeTestApi(payload: {
  mode: "exact" | "transfer" | "ai_twin";
  subject: SubjectCode | "ALL";
  kind: "full" | "subject";
  includeRectified?: boolean;
  llmSettings?: LlmSettings;
}): Promise<{ test: MockTest; warning?: string; db: PortalDatabase }> {
  const res = await fetch("/api/mistakes/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Failed to generate mistake test");
  }
  return res.json();
}

export async function generateMockTest(payload: {
  kind: "full" | "subject";
  subject: SubjectCode | "ALL";
  questionCount?: number;
  title?: string;
  difficultyBias?: string;
  useLlm: boolean;
  llmSettings?: LlmSettings;
}): Promise<{
  test: MockTest;
  llmGeneratedCount: number;
  warning?: string;
  db: PortalDatabase;
}> {
  const res = await fetch("/api/tests/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Failed to generate test");
  }
  return res.json();
}

export async function explainQuestionApi(payload: {
  testId: string;
  questionId: string;
  userDoubt?: string;
  llmSettings?: LlmSettings;
}): Promise<{ explanation: string; fromLlm: boolean }> {
  const res = await fetch("/api/explain", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Failed to explain question");
  }
  return res.json();
}

export async function resetSeedApi(): Promise<{ db: PortalDatabase }> {
  const res = await fetch("/api/reset-seed", {
    method: "POST",
    credentials: "include",
  });
  if (!res.ok) throw new Error("Failed to reset data");
  return res.json();
}
