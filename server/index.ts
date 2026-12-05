import cors from "cors";
import express from "express";
import fs from "node:fs";
import path from "node:path";
import { requiresAccountForTest } from "../shared/access";
import { FORMULA_CHEAT_SHEET } from "../shared/formulaSheet";
import { SUBJECT_META, evaluateAttempt } from "../shared/scoring";
import { buildFullLengthTest, buildMistakeTransferQuestions } from "../shared/testBuilder";
import type {
  LlmSettings,
  MockTest,
  Question,
  SubjectCode,
  TestAttempt,
  UserQuestionResponse,
} from "../shared/types";
import {
  clearSessionCookie,
  getAuthFromRequest,
  requireAdmin,
  requireAuth,
  setSessionCookie,
  validateSessionSecret,
  verifyPassword,
} from "./auth";
import {
  explainQuestionWithLlm,
  generateMistakeTwinQuestions,
  generatePersonalizedCheatSheet,
  generateTestWithOptionalLlm,
} from "./llm";
import {
  isSmtpConfigured,
  sendPasswordResetEmail,
  sendUsernameReminderEmail,
} from "./mailer";
// Load .env manually without external dependency
const envPath = path.resolve(process.cwd(), ".env");
if (fs.existsSync(envPath)) {
  const lines = fs.readFileSync(envPath, "utf-8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1).trim();
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

validateSessionSecret();

if (process.env.NODE_ENV === "production" && !process.env.DATABASE_URL?.trim()) {
  throw new Error("DATABASE_URL is required in production. SQLite is only for local development.");
}

const persistence = process.env.DATABASE_URL?.trim()
  ? await import("./postgresDb")
  : await import("./sqliteDb");

if ("initializePostgresDatabase" in persistence) {
  await persistence.initializePostgresDatabase();
} else {
  persistence.getBootstrapData(null);
}

const app = express();
const PORT = Number(process.env.PORT || 3001);

function asyncRoute(
  handler: (req: express.Request, res: express.Response) => Promise<void>
): express.RequestHandler {
  return (req, res, next) => {
    void handler(req, res).catch(next);
  };
}

async function getBootstrapForUser(userId: string | null) {
  const db = await persistence.getBootstrapData(userId);
  if (!userId) {
    db.tests = db.tests.map((test) =>
      requiresAccountForTest(test) ? { ...test, questions: [] } : test
    );
  }
  return db;
}

const allowedOrigins = new Set(
  (process.env.CORS_ORIGINS ??
    (process.env.NODE_ENV === "production" ? "" : "http://localhost:5173"))
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean)
);

app.use(
  cors({
    origin: (origin, callback) => {
      callback(null, !origin || allowedOrigins.has(origin));
    },
    credentials: true,
  })
);
app.use(express.json({ limit: "5mb" }));

app.get(
  "/api/health",
  asyncRoute(async (_req, res) => {
    if ("checkPostgresConnection" in persistence) {
      await persistence.checkPostgresConnection();
    } else {
      persistence.getBootstrapData(null);
    }
    res.json({ ok: true, timestamp: new Date().toISOString() });
  })
);

app.get("/api/llm-status", (_req, res) => {
  res.json({
    defaultProvider: "gemini",
    defaultModel: process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
  });
});

app.get(
  "/api/bootstrap",
  asyncRoute(async (req, res) => {
    const auth = getAuthFromRequest(req);
    const db = await getBootstrapForUser(auth?.userId ?? null);
    res.json(db);
  })
);

app.get("/api/formula-cheat-sheet", (req, res) => {
  const auth = getAuthFromRequest(req);
  const formulas = auth
    ? FORMULA_CHEAT_SHEET
    : FORMULA_CHEAT_SHEET.filter((entry) => entry.subject === "EM");
  res.json(formulas);
});

// ==================== AUTH ROUTES ====================

app.post("/api/auth/login", asyncRoute(async (req, res) => {
  const { username, password } = req.body as { username?: string; password?: string };
  if (!username || !password) {
    res.status(400).json({ error: "Username and password are required." });
    return;
  }
  const user = await persistence.authenticateUser(username, password, verifyPassword);
  if (!user) {
    res.status(401).json({ error: "Invalid username or password." });
    return;
  }
  setSessionCookie(res, user.id, user.role);
  res.json({ user, db: await persistence.getBootstrapData(user.id) });
}));

app.post("/api/auth/register", asyncRoute(async (req, res) => {
  try {
    const { username, displayName, password, recoveryEmail } = req.body as {
      username?: string;
      displayName?: string;
      password?: string;
      recoveryEmail?: string;
    };
    const user = await persistence.registerUser({
      username: username || "",
      displayName: displayName || "",
      password: password || "",
      recoveryEmail,
    });
    setSessionCookie(res, user.id, user.role);
    res.json({ user, db: await persistence.getBootstrapData(user.id) });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : "Registration failed" });
  }
}));

app.post("/api/auth/forgot-password", async (req, res) => {
  try {
    const { email } = req.body as { email?: string };
    const created = await persistence.createPasswordResetToken(email || "");
    if (!created) {
      // Generic response prevents email enumeration when SMTP is active
      if (isSmtpConfigured()) {
        res.json({
          ok: true,
          emailSent: true,
          message: "If an account matches that email, a password reset link has been sent to your inbox.",
        });
        return;
      }
      res.status(404).json({
        error: "No student account is linked with that email address.",
      });
      return;
    }

    const origin = `${req.protocol}://${req.get("host")}`;
    const resetUrl = `${origin}/?resetToken=${encodeURIComponent(created.token)}`;
    const mailRes = await sendPasswordResetEmail({
      to: created.email,
      username: created.username,
      resetUrl,
    });

    if (mailRes.sent) {
      res.json({
        ok: true,
        emailSent: true,
        message: "If an account matches that email, a password reset link has been sent to your inbox.",
      });
    } else {
      // Local dev fallback when SMTP isn't configured in .env yet
      res.json({
        ok: true,
        emailSent: false,
        localResetUrl: resetUrl,
        message:
          "Reset link generated! (SMTP email delivery is not configured in .env yet — click the reset link below to test locally.)",
      });
    }
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : "Could not create reset link" });
  }
});

app.get("/api/auth/reset-password/verify", asyncRoute(async (req, res) => {
  const token = String(req.query.token || "");
  res.json(await persistence.verifyResetTokenInfo(token));
}));

app.post("/api/auth/reset-password/confirm", asyncRoute(async (req, res) => {
  try {
    const { token, newPassword } = req.body as { token?: string; newPassword?: string };
    const username = await persistence.consumeResetTokenAndUpdatePassword(token || "", newPassword || "");
    res.json({
      ok: true,
      username,
      message: `Password updated for @${username}. Redirecting to Sign In...`,
    });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : "Reset failed" });
  }
}));

app.post("/api/auth/forgot-username", async (req, res) => {
  try {
    const { email } = req.body as { email?: string };
    const usernames = await persistence.findUsernamesByEmail(email || "");
    if (usernames.length === 0) {
      if (isSmtpConfigured()) {
        res.json({
          ok: true,
          emailSent: true,
          message: "If an account matches that email, your username has been sent to your inbox.",
        });
        return;
      }
      res.status(404).json({ error: "No student account is linked with that email address." });
      return;
    }

    const mailRes = await sendUsernameReminderEmail({
      to: email!.trim().toLowerCase(),
      usernames,
    });
    if (mailRes.sent) {
      res.json({
        ok: true,
        emailSent: true,
        message: "If an account matches that email, your username has been sent to your inbox.",
      });
    } else {
      res.json({
        ok: true,
        emailSent: false,
        usernames,
        message: `Your registered username(s): ${usernames.map((u) => `@${u}`).join(", ")}`,
      });
    }
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : "Could not recover username" });
  }
});

app.post("/api/auth/recovery-email", requireAuth, asyncRoute(async (req, res) => {
  try {
    const auth = (req as express.Request & { auth: { userId: string } }).auth;
    const { recoveryEmail } = req.body as { recoveryEmail?: string };
    const user = await persistence.updateRecoveryEmail(auth.userId, recoveryEmail || "");
    res.json({ user });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : "Failed to update email" });
  }
}));

app.post("/api/feedback", asyncRoute(async (req, res) => {
  try {
    const { category, name, email, message } = req.body as {
      category?: "feedback" | "brand_collab" | "bug";
      name?: string;
      email?: string;
      message?: string;
    };
    const entry = await persistence.saveFeedback({
      category: category === "brand_collab" || category === "bug" ? category : "feedback",
      name: name || "",
      email: email || "",
      message: message || "",
    });
    res.json({ entry });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : "Failed to submit feedback" });
  }
}));

app.post("/api/admin/reset-user-password", requireAdmin, asyncRoute(async (req, res) => {
  try {
    const { username, newPassword } = req.body as { username?: string; newPassword?: string };
    await persistence.adminResetUserPassword(username || "", newPassword || "");
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : "Reset failed" });
  }
}));

app.post("/api/auth/logout", asyncRoute(async (_req, res) => {
  clearSessionCookie(res);
  res.json({ ok: true, db: await getBootstrapForUser(null) });
}));

app.post("/api/auth/change-password", requireAuth, asyncRoute(async (req, res) => {
  try {
    const auth = (req as express.Request & { auth: { userId: string } }).auth;
    const { currentPassword, newPassword } = req.body as {
      currentPassword?: string;
      newPassword?: string;
    };
    const user = await persistence.changeUserPassword(
      auth.userId,
      currentPassword || "",
      newPassword || "",
      verifyPassword
    );
    res.json({ user });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : "Failed to change password" });
  }
}));

// ==================== ANALYTICS HEARTBEAT & ADMIN ====================

app.post("/api/analytics/heartbeat", asyncRoute(async (req, res) => {
  const auth = getAuthFromRequest(req);
  const { sessionId, visitorId, deltaSeconds, activeTab } = req.body as {
    sessionId?: string;
    visitorId?: string;
    deltaSeconds?: number;
    activeTab?: string;
  };
  if (sessionId && visitorId) {
    await persistence.recordSessionHeartbeat({
      sessionId,
      visitorId,
      userId: auth?.userId ?? null,
      deltaSeconds: Number(deltaSeconds) || 0,
      activeTab,
    });
  }
  res.json({ ok: true });
}));

app.get("/api/admin/analytics", requireAdmin, asyncRoute(async (_req, res) => {
  const analytics = await persistence.getAdminAnalytics();
  res.json(analytics);
}));

// ==================== ATTEMPTS & LEADERBOARD ====================

app.get("/api/leaderboard/:testId", asyncRoute(async (req, res) => {
  const testId = String(req.params.testId);
  const entries = await persistence.getLeaderboardForTest(testId);
  res.json({ testId, entries });
}));

app.post("/api/attempts", asyncRoute(async (req, res) => {
  const auth = getAuthFromRequest(req);
  const user = auth ? await persistence.getUserById(auth.userId) : null;
  const { testId, startedAt, timeSpentSeconds, responses } = req.body as {
    testId: string;
    startedAt: string;
    timeSpentSeconds: number;
    responses: Record<string, UserQuestionResponse>;
  };

  const test = await persistence.getTestById(testId);
  if (!test) {
    res.status(404).json({ error: "Mock test not found" });
    return;
  }
  if (!auth && requiresAccountForTest(test)) {
    res.status(401).json({ error: "Create a free account or sign in to take this test." });
    return;
  }

  const summary = evaluateAttempt(test.questions, responses || {});
  const rawAttempt: TestAttempt = {
    id: `attempt-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    userId: auth?.userId,
    username: user?.username,
    testId: test.id,
    testTitle: test.title,
    kind: test.kind,
    category: test.category,
    subject: test.subject,
    origin: "user",
    sourceLabel: test.sourceLabel || "Portal Attempt",
    startedAt: startedAt || new Date().toISOString(),
    submittedAt: new Date().toISOString(),
    timeSpentSeconds: Number(timeSpentSeconds) || 0,
    responses: responses || {},
    summary,
  };

  if (auth) {
    const savedAttempt = await persistence.saveNewAttempt(auth.userId, test, rawAttempt);
    const db = await persistence.getBootstrapData(auth.userId);
    res.json({ attempt: savedAttempt, guestMode: false, db });
    return;
  }

  // Guest preview evaluation: calculate where they would rank without forcing login first
  const lb = await persistence.getLeaderboardForTest(test.id);
  const betterCount = lb.filter((e) => e.score > summary.obtainedMarks).length;
  const guestAttempt: TestAttempt = {
    ...rawAttempt,
    rank: betterCount + 1,
    totalAttemptedUsers: lb.length + 1,
  };
  res.json({ attempt: guestAttempt, guestMode: true, db: await getBootstrapForUser(null) });
}));

// ==================== MISTAKE-ONLY MOCK GENERATOR ====================

app.post("/api/mistakes/generate", requireAuth, async (req, res) => {
  try {
    const auth = (req as express.Request & { auth: { userId: string } }).auth;
    const {
      mode,
      subject,
      kind,
      includeRectified,
      llmSettings,
    } = req.body as {
      mode: "exact" | "transfer" | "ai_twin";
      subject: SubjectCode | "ALL";
      kind: "full" | "subject";
      includeRectified?: boolean;
      llmSettings?: LlmSettings;
    };

    const mistakePool = await persistence.getActiveMistakesForUser(auth.userId, subject || "ALL", Boolean(includeRectified));
    if (mistakePool.length === 0) {
      res.status(400).json({
        error: "No matching active mistakes found! Attempt a mock first or include rectified mistakes.",
      });
      return;
    }

    const targetCount = kind === "full" ? 65 : Math.min(25, Math.max(5, mistakePool.length));
    const selectedMistakes = mistakePool.slice(0, targetCount);
    const testId = `mistake-${Date.now()}`;
    const createdAt = new Date().toISOString();

    let finalQuestions: Question[] = [];
    let warning: string | undefined;

    if (mode === "transfer") {
      finalQuestions = buildMistakeTransferQuestions({
        testId,
        mistakes: selectedMistakes.map((m) => m.question),
        seed: Date.now() % 100000,
        maxTriplets: kind === "full" ? 12 : 6,
      });
    } else if (mode === "ai_twin") {
      const effectiveSettings: LlmSettings = llmSettings ?? {
        provider: "gemini",
        apiKey: "",
        model: process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
      };
      const usingServerKey =
        !effectiveSettings.apiKey?.trim() && effectiveSettings.provider === "gemini";

      if (usingServerKey) {
        const quota = await persistence.checkAndIncrementAiQuota(auth.userId);
        if (!quota.allowed) {
          res.status(429).json({
            error: "Daily free AI quota reached. Use Exact Mistake Mode or add your own API key in AI Settings.",
          });
          return;
        }
      }

      try {
        const aiTwins = await generateMistakeTwinQuestions({
          settings: effectiveSettings,
          seedMistakes: selectedMistakes.slice(0, 24).map((m) => m.question),
          testId,
          startQNo: 1,
        });
        finalQuestions = aiTwins;
      } catch (err) {
        warning =
          err instanceof Error
            ? `AI Twin fallback to exact mistake questions: ${err.message}`
            : "Fell back to exact mistake questions.";
      }
    }

    // Fill with exact mistake questions if mode === "exact" or AI returned fewer
    if (mode !== "transfer") {
      const usedPrompts = new Set(finalQuestions.map((q) => q.prompt));
      for (const m of selectedMistakes) {
        if (finalQuestions.length >= targetCount) break;
        if (usedPrompts.has(m.question.prompt)) continue;
        usedPrompts.add(m.question.prompt);
        finalQuestions.push({
          ...m.question,
          id: `${testId}-q${finalQuestions.length + 1}`,
          qNo: finalQuestions.length + 1,
        });
      }

      // If full-length (65 Qs) requested and unique mistakes < 65, pad cleanly from weak/core topics
      if (kind === "full" && finalQuestions.length < 65) {
        const padTest = buildFullLengthTest({
          id: `${testId}-pad`,
          title: "pad",
          subtitle: "pad",
          source: "parametric",
          seed: Date.now() % 100000,
          createdAt,
        });
        for (const pq of padTest.questions) {
          if (finalQuestions.length >= 65) break;
          if (usedPrompts.has(pq.prompt)) continue;
          usedPrompts.add(pq.prompt);
          finalQuestions.push({
            ...pq,
            id: `${testId}-q${finalQuestions.length + 1}`,
            qNo: finalQuestions.length + 1,
          });
        }
      }
    }

    const totalMarks = finalQuestions
      .filter((q) => !q.isWorkedExample)
      .reduce((s, q) => s + q.marks, 0);
    const subjLabel =
      subject && subject !== "ALL" ? SUBJECT_META[subject].short : "All Subjects";
    const modeLabel =
      mode === "transfer"
        ? "Transfer Progression (Worked → Matched → Unseen)"
        : mode === "ai_twin"
        ? "AI Mistake Twins + Exact"
        : "Exact Past Mistakes";
    const test: MockTest = {
      id: testId,
      ownerUserId: auth.userId,
      title: `Mistake Redemption ${kind === "full" ? "Full Mock" : "Drill"} — ${subjLabel}`,
      subtitle: `${finalQuestions.length} Items · ${totalMarks} Scored Marks · ${modeLabel}`,
      kind: kind === "full" ? "full" : "subject",
      category: "mistake",
      subject: subject || "ALL",
      source: mode === "ai_twin" ? "llm" : "parametric",
      sourceLabel: "Mistake Redemption",
      durationMinutes: kind === "full" ? 180 : Math.max(20, finalQuestions.length * 3),
      totalMarks,
      questions: finalQuestions,
      createdAt,
    };

    await persistence.saveNewTest(test);
    res.json({ test, warning, db: await persistence.getBootstrapData(auth.userId) });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : "Failed to build mistake test",
    });
  }
});

app.post("/api/mistakes/cheat-sheet", requireAuth, async (req, res) => {
  try {
    const auth = (req as express.Request & { auth: { userId: string } }).auth;
    const { llmSettings } = req.body as { llmSettings?: LlmSettings };
    const mistakes = await persistence.getActiveMistakesForUser(auth.userId, "ALL", false);
    if (mistakes.length === 0) {
      res.status(400).json({ error: "No active mistakes yet — take a mock test first!" });
      return;
    }

    const effectiveSettings: LlmSettings = llmSettings ?? {
      provider: "gemini",
      apiKey: "",
      model: process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
    };
    const usingServerKey =
      !effectiveSettings.apiKey?.trim() && effectiveSettings.provider === "gemini";

    if (usingServerKey) {
      const quota = await persistence.checkAndIncrementAiQuota(auth.userId);
      if (!quota.allowed) {
        res.status(429).json({
          error: "Daily free AI quota reached. Add your own API key in AI Settings for unlimited use.",
        });
        return;
      }
    }

    const sheet = await generatePersonalizedCheatSheet({
      settings: effectiveSettings,
      mistakes: mistakes.map((m) => ({
        subject: m.subject,
        topic: m.topic,
        wrongCount: m.wrongCount,
        prompt: m.question.prompt,
        explanation: m.question.detailedSolution || m.question.explanation,
      })),
    });
    res.json(sheet);
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : "Failed to generate personalized cheat sheet",
    });
  }
});

// ==================== AI GENERATOR / EXPLAIN ====================

app.post("/api/tests/generate", requireAuth, async (req, res) => {
  try {
    const auth = (req as express.Request & { auth: { userId: string } }).auth;
    const {
      kind,
      subject,
      questionCount,
      title,
      difficultyBias,
      useLlm,
      llmSettings,
    } = req.body as {
      kind: "full" | "subject";
      subject: SubjectCode | "ALL";
      questionCount?: number;
      title?: string;
      difficultyBias?: string;
      useLlm: boolean;
      llmSettings?: LlmSettings;
    };

    if (useLlm && (!llmSettings?.apiKey?.trim()) && (!llmSettings || llmSettings.provider === "gemini")) {
      const quota = await persistence.checkAndIncrementAiQuota(auth.userId);
      if (!quota.allowed) {
        res.status(429).json({
          error: "Daily free AI generation limit reached. Uncheck LLM mode or add your own API key in AI Settings.",
        });
        return;
      }
    }

    const result = await generateTestWithOptionalLlm({
      kind: kind === "subject" ? "subject" : "full",
      subject: subject || "ALL",
      questionCount,
      title,
      difficultyBias,
      useLlm: Boolean(useLlm),
      llmSettings,
    });

    result.test.ownerUserId = auth.userId;
    await persistence.saveNewTest(result.test);
    res.json({
      test: result.test,
      llmGeneratedCount: result.llmGeneratedCount,
      warning: result.warning,
      db: await persistence.getBootstrapData(auth.userId),
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : "Failed to generate mock test",
    });
  }
});

app.post("/api/explain", requireAuth, async (req, res) => {
  try {
    const auth = (req as express.Request & { auth: { userId: string } }).auth;
    const { testId, questionId, userDoubt, llmSettings } = req.body as {
      testId: string;
      questionId: string;
      userDoubt?: string;
      llmSettings?: LlmSettings;
    };
    const test = await persistence.getTestById(testId);
    const question = test?.questions.find((q) => q.id === questionId);
    if (!question) {
      res.status(404).json({ error: "Question not found" });
      return;
    }

    const effectiveSettings: LlmSettings = llmSettings ?? {
      provider: "gemini",
      apiKey: "",
      model: process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
    };
    const usingServerKey =
      !effectiveSettings.apiKey?.trim() &&
      effectiveSettings.provider === "gemini" &&
      Boolean(process.env.GEMINI_API_KEY?.trim());

    if (usingServerKey) {
      const quota = await persistence.checkAndIncrementAiQuota(auth.userId);
      if (!quota.allowed) {
        res.json({
          explanation: `${question.detailedSolution || question.explanation}\n\n(Daily free AI tutor quota reached — add your own API key in AI Settings for unlimited custom follow-ups.)`,
          fromLlm: false,
        });
        return;
      }
    }

    const hasKey =
      Boolean(effectiveSettings.apiKey?.trim()) ||
      usingServerKey ||
      effectiveSettings.provider === "ollama";

    if (!hasKey) {
      res.json({
        explanation: question.detailedSolution || question.explanation,
        fromLlm: false,
      });
      return;
    }

    const explanation = await explainQuestionWithLlm(effectiveSettings, question, userDoubt);
    res.json({ explanation, fromLlm: true });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : "Failed to explain question",
    });
  }
});

app.delete("/api/tests/:id", requireAuth, asyncRoute(async (req, res) => {
  const auth = (req as express.Request & { auth: { userId: string; role: string } }).auth;
  const ok = await persistence.deleteTestById(String(req.params.id), auth.userId, auth.role === "admin");
  if (!ok) {
    res.status(403).json({ error: "Cannot delete this test" });
    return;
  }
  res.json({ db: await persistence.getBootstrapData(auth.userId) });
}));

app.post("/api/reset-seed", requireAdmin, asyncRoute(async (_req, res) => {
  await persistence.resetPortalDatabase();
  const auth = getAuthFromRequest(_req);
  res.json({ db: await persistence.getBootstrapData(auth?.userId ?? null) });
}));

// Serve built Vite SPA in production
const distDir = path.resolve(process.cwd(), "dist");
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get("*", (_req, res) => {
    res.sendFile(path.join(distDir, "index.html"));
  });
}

app.use(
  (error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error("Unhandled API request error:", error);
    res.status(500).json({ error: "Internal server error." });
  }
);

app.listen(PORT, () => {
  console.log(`GATE CS Mock Portal server running on http://localhost:${PORT}`);
});
