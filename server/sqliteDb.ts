import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { round2 } from "../shared/scoring";
import { createSeedDatabase } from "../shared/seedData";
import type {
  AdminAnalytics,
  AuthUser,
  FeedbackEntry,
  LeaderboardEntry,
  MistakeItem,
  MockTest,
  PortalDatabase,
  Question,
  SubjectCode,
  TestAttempt,
  UserQuestionResponse,
} from "../shared/types";
import { hashPassword } from "./auth";

const DATA_DIR = path.resolve(process.cwd(), "data");
const DB_PATH = path.join(DATA_DIR, "gate-portal.sqlite");

let dbInstance: DatabaseSync | null = null;

function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const db = new DatabaseSync(DB_PATH);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      display_name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'user',
      recovery_email TEXT,
      must_change_password INTEGER NOT NULL DEFAULT 0,
      ai_daily_limit INTEGER NOT NULL DEFAULT 5,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS feedbacks (
      id TEXT PRIMARY KEY,
      category TEXT NOT NULL,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      message TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS tests (
      id TEXT PRIMARY KEY,
      owner_user_id TEXT,
      kind TEXT NOT NULL,
      category TEXT NOT NULL,
      subject TEXT NOT NULL,
      title TEXT NOT NULL,
      subtitle TEXT NOT NULL,
      source TEXT NOT NULL,
      source_label TEXT,
      duration_minutes INTEGER NOT NULL,
      total_marks INTEGER NOT NULL,
      questions_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS attempts (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      test_id TEXT NOT NULL,
      test_title TEXT NOT NULL,
      kind TEXT NOT NULL,
      category TEXT NOT NULL,
      subject TEXT NOT NULL,
      origin TEXT NOT NULL,
      source_label TEXT,
      score REAL NOT NULL,
      total_marks INTEGER NOT NULL,
      accuracy REAL NOT NULL,
      time_spent_seconds INTEGER NOT NULL,
      started_at TEXT NOT NULL,
      submitted_at TEXT NOT NULL,
      responses_json TEXT NOT NULL,
      summary_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS mistakes (
      user_id TEXT NOT NULL,
      question_key TEXT NOT NULL,
      question_id TEXT NOT NULL,
      test_id TEXT NOT NULL,
      test_title TEXT NOT NULL,
      subject TEXT NOT NULL,
      topic TEXT NOT NULL,
      marks INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'active',
      wrong_count INTEGER NOT NULL DEFAULT 1,
      last_wrong_at TEXT NOT NULL,
      rectified_at TEXT,
      question_json TEXT NOT NULL,
      PRIMARY KEY (user_id, question_key)
    );

    CREATE TABLE IF NOT EXISTS ai_usage (
      user_id TEXT NOT NULL,
      usage_date TEXT NOT NULL,
      count INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (user_id, usage_date)
    );

    CREATE TABLE IF NOT EXISTS analytics_sessions (
      session_id TEXT PRIMARY KEY,
      visitor_id TEXT NOT NULL,
      user_id TEXT,
      visit_date TEXT NOT NULL,
      started_at TEXT NOT NULL,
      last_seen_at TEXT NOT NULL,
      duration_seconds INTEGER NOT NULL DEFAULT 0,
      active_tab TEXT
    );

    CREATE TABLE IF NOT EXISTS password_reset_tokens (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      used INTEGER NOT NULL DEFAULT 0
    );
  `);
  // Safe migration for existing SQLite files lacking recovery_email
  const cols = db.prepare("PRAGMA table_info(users)").all() as { name: string }[];
  if (!cols.some((c) => c.name === "recovery_email")) {
    db.exec("ALTER TABLE users ADD COLUMN recovery_email TEXT;");
  }
  dbInstance = db;
  ensureSeeded(db);
  return db;
}

export function questionCanonicalKey(q: Question): string {
  const norm = `${q.subject}:${q.prompt.trim().toLowerCase().slice(0, 160)}`;
  return crypto.createHash("sha1").update(norm).digest("hex").slice(0, 16);
}

function insertTestRow(db: DatabaseSync, t: MockTest): void {
  db.prepare(
    `INSERT OR REPLACE INTO tests (
      id, owner_user_id, kind, category, subject, title, subtitle, source, source_label,
      duration_minutes, total_marks, questions_json, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    t.id,
    t.ownerUserId ?? null,
    t.kind,
    t.category ?? (t.kind === "full" ? "full" : "subject"),
    t.subject,
    t.title,
    t.subtitle,
    t.source,
    t.sourceLabel ?? null,
    t.durationMinutes,
    t.totalMarks,
    JSON.stringify(t.questions),
    t.createdAt
  );
}

export function syncMistakesForAttempt(
  db: DatabaseSync,
  userId: string,
  test: MockTest,
  attempt: TestAttempt
): void {
  const qMap = new Map<string, Question>();
  for (const q of test.questions) qMap.set(q.id, q);

  const upsertWrong = db.prepare(`
    INSERT INTO mistakes (
      user_id, question_key, question_id, test_id, test_title, subject, topic, marks,
      status, wrong_count, last_wrong_at, rectified_at, question_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', 1, ?, NULL, ?)
    ON CONFLICT(user_id, question_key) DO UPDATE SET
      status = 'active',
      wrong_count = mistakes.wrong_count + 1,
      last_wrong_at = excluded.last_wrong_at,
      rectified_at = NULL,
      question_id = excluded.question_id,
      test_id = excluded.test_id,
      test_title = excluded.test_title
  `);

  const rectifyCorrect = db.prepare(`
    UPDATE mistakes
    SET status = 'rectified', rectified_at = ?
    WHERE user_id = ? AND question_key = ? AND status = 'active'
  `);

  for (const ev of attempt.summary.questionResults) {
    const q = qMap.get(ev.questionId);
    if (!q || q.isWorkedExample) continue;
    const qKey = questionCanonicalKey(q);
    if (ev.outcome === "wrong") {
      upsertWrong.run(
        userId,
        qKey,
        q.id,
        test.id,
        test.title,
        q.subject,
        q.topic,
        q.marks,
        attempt.submittedAt,
        JSON.stringify(q)
      );
    } else if (ev.outcome === "correct") {
      rectifyCorrect.run(attempt.submittedAt, userId, qKey);
    }
  }
}

function insertAttemptRow(db: DatabaseSync, userId: string, test: MockTest, a: TestAttempt): void {
  db.prepare(
    `INSERT OR REPLACE INTO attempts (
      id, user_id, test_id, test_title, kind, category, subject, origin, source_label,
      score, total_marks, accuracy, time_spent_seconds, started_at, submitted_at,
      responses_json, summary_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    a.id,
    userId,
    a.testId,
    a.testTitle,
    a.kind,
    a.category ?? test.category ?? (a.kind === "full" ? "full" : "subject"),
    a.subject,
    a.origin,
    a.sourceLabel ?? null,
    a.summary.obtainedMarks,
    a.summary.totalMarks,
    a.summary.accuracy,
    a.timeSpentSeconds,
    a.startedAt,
    a.submittedAt,
    JSON.stringify(a.responses),
    JSON.stringify(a.summary)
  );
  syncMistakesForAttempt(db, userId, test, a);
}

function syncPublicUnattemptedTests(db: DatabaseSync): void {
  const seed = createSeedDatabase();
  const hasAttemptStmt = db.prepare(
    "SELECT COUNT(*) as c FROM attempts WHERE test_id = ? AND user_id NOT LIKE 'peer-%'"
  );
  const ownerCheckStmt = db.prepare("SELECT owner_user_id FROM tests WHERE id = ?");
  db.exec("BEGIN");
  try {
    for (const test of seed.tests) {
      if (test.ownerUserId) continue;
      const existing = ownerCheckStmt.get(test.id) as { owner_user_id: string | null } | undefined;
      if (existing && existing.owner_user_id) continue;
      const attemptCount = (hasAttemptStmt.get(test.id) as { c: number }).c;
      if (attemptCount === 0) {
        insertTestRow(db, test);
      }
    }
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

function ensureSeeded(db: DatabaseSync): void {
  const userCount = (db.prepare("SELECT COUNT(*) as c FROM users").get() as { c: number }).c;
  if (userCount > 0) {
    syncPublicUnattemptedTests(db);
    return;
  }

  const ownerPassword = process.env.OWNER_DEFAULT_PASSWORD?.trim();
  const adminPassword = process.env.ADMIN_DEFAULT_PASSWORD?.trim();
  if (!ownerPassword || ownerPassword.length < 16) {
    throw new Error("OWNER_DEFAULT_PASSWORD must be set to a unique password of at least 16 characters.");
  }
  if (!adminPassword || adminPassword.length < 16) {
    throw new Error("ADMIN_DEFAULT_PASSWORD must be set to a unique password of at least 16 characters.");
  }
  if (ownerPassword === adminPassword) {
    throw new Error("OWNER_DEFAULT_PASSWORD and ADMIN_DEFAULT_PASSWORD must be different.");
  }

  const now = new Date().toISOString();

  // Seed the owner and administrator accounts with deployment-provided credentials.
  const seedUsers = [
    {
      id: "user-naveen5070",
      username: "naveen5070",
      displayName: "Naveen Kumar",
      password: ownerPassword,
      role: "user",
      mustChange: 0,
      aiLimit: -1,
    },
    {
      id: "user-admin",
      username: "admin",
      displayName: "Portal Administrator",
      password: adminPassword,
      role: "admin",
      mustChange: 1,
      aiLimit: -1,
    },
  ];

  const insUser = db.prepare(
    `INSERT INTO users (id, username, display_name, password_hash, role, recovery_email, must_change_password, ai_daily_limit, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const u of seedUsers) {
    const recEmail =
      u.username === "naveen5070" ? process.env.OWNER_RECOVERY_EMAIL?.trim().toLowerCase() || null : null;
    insUser.run(u.id, u.username, u.displayName, hashPassword(u.password), u.role, recEmail, u.mustChange, u.aiLimit, now);
  }

  // Seed shared tests and the owner's existing sample history.
  const seed = createSeedDatabase();
  const testMap = new Map<string, MockTest>();
  for (const t of seed.tests) {
    insertTestRow(db, t);
    testMap.set(t.id, t);
  }

  for (const a of seed.attempts) {
    const test = testMap.get(a.testId);
    if (test) insertAttemptRow(db, "user-naveen5070", test, a);
  }
}

function rowToUser(row: Record<string, unknown>, db: DatabaseSync): AuthUser {
  const today = new Date().toISOString().slice(0, 10);
  const usageRow = db
    .prepare("SELECT count FROM ai_usage WHERE user_id = ? AND usage_date = ?")
    .get(String(row.id), today) as { count: number } | undefined;
  return {
    id: String(row.id),
    username: String(row.username),
    displayName: String(row.display_name),
    role: row.role === "admin" ? "admin" : "user",
    recoveryEmail: row.recovery_email ? String(row.recovery_email) : undefined,
    aiDailyLimit: Number(row.ai_daily_limit),
    aiUsedToday: usageRow?.count ?? 0,
    mustChangePassword: Number(row.must_change_password) === 1,
    createdAt: String(row.created_at),
  };
}

export function getUserById(userId: string): AuthUser | null {
  const db = getDb();
  const row = db.prepare("SELECT * FROM users WHERE id = ?").get(userId) as
    | Record<string, unknown>
    | undefined;
  return row ? rowToUser(row, db) : null;
}

export function authenticateUser(
  username: string,
  password: string,
  verifyFn: (pw: string, hash: string) => boolean
): AuthUser | null {
  const db = getDb();
  const row = db
    .prepare("SELECT * FROM users WHERE LOWER(username) = LOWER(?)")
    .get(username.trim()) as Record<string, unknown> | undefined;
  if (!row) return null;
  if (!verifyFn(password, String(row.password_hash))) return null;
  return rowToUser(row, db);
}

export function registerUser(opts: {
  username: string;
  displayName: string;
  password: string;
  recoveryEmail?: string;
}): AuthUser {
  const db = getDb();
  const cleanUser = opts.username.trim().toLowerCase();
  if (!/^[a-z0-9_]{3,24}$/.test(cleanUser)) {
    throw new Error("Username must be 3–24 characters (letters, numbers, underscore).");
  }
  if (opts.password.length < 4) {
    throw new Error("Password must be at least 4 characters.");
  }
  const existing = db
    .prepare("SELECT id FROM users WHERE LOWER(username) = ?")
    .get(cleanUser);
  if (existing) {
    throw new Error("That username is already taken.");
  }
  const cleanEmail = opts.recoveryEmail?.trim().toLowerCase() || null;
  const id = `user-${crypto.randomUUID().slice(0, 12)}`;
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO users (id, username, display_name, password_hash, role, recovery_email, must_change_password, ai_daily_limit, created_at)
     VALUES (?, ?, ?, ?, 'user', ?, 0, 5, ?)`
  ).run(id, cleanUser, opts.displayName.trim() || cleanUser, hashPassword(opts.password), cleanEmail, now);
  return getUserById(id)!;
}

export function createPasswordResetToken(email: string): {
  token: string;
  username: string;
  email: string;
} | null {
  const db = getDb();
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes("@")) {
    throw new Error("Please enter a valid email address.");
  }
  const row = db
    .prepare(
      "SELECT id, username, role, recovery_email FROM users WHERE LOWER(recovery_email) = ? AND role != 'admin' LIMIT 1"
    )
    .get(cleanEmail) as
    | { id: string; username: string; role: string; recovery_email: string }
    | undefined;
  if (!row) return null;

  const rawToken = crypto.randomBytes(24).toString("base64url");
  const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
  const expiresAt = Date.now() + 15 * 60 * 1000; // 15 minutes
  db.prepare(
    `INSERT INTO password_reset_tokens (token_hash, user_id, expires_at, used) VALUES (?, ?, ?, 0)`
  ).run(tokenHash, row.id, expiresAt);

  return { token: rawToken, username: row.username, email: row.recovery_email };
}

export function verifyResetTokenInfo(token: string): { valid: boolean; username?: string } {
  const db = getDb();
  if (!token) return { valid: false };
  const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
  const row = db
    .prepare(
      `SELECT t.expires_at, t.used, u.username
       FROM password_reset_tokens t
       JOIN users u ON u.id = t.user_id
       WHERE t.token_hash = ?`
    )
    .get(tokenHash) as { expires_at: number; used: number; username: string } | undefined;
  if (!row || row.used === 1 || Date.now() > row.expires_at) {
    return { valid: false };
  }
  return { valid: true, username: row.username };
}

export function consumeResetTokenAndUpdatePassword(token: string, newPassword: string): string {
  const db = getDb();
  if (!token) throw new Error("Invalid or missing reset link.");
  if (newPassword.length < 4) {
    throw new Error("New password must be at least 4 characters.");
  }
  const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
  const row = db
    .prepare(
      `SELECT t.user_id, t.expires_at, t.used, u.username
       FROM password_reset_tokens t
       JOIN users u ON u.id = t.user_id
       WHERE t.token_hash = ?`
    )
    .get(tokenHash) as
    | { user_id: string; expires_at: number; used: number; username: string }
    | undefined;
  if (!row || row.used === 1 || Date.now() > row.expires_at) {
    throw new Error("This password reset link has expired or already been used.");
  }

  db.prepare("UPDATE users SET password_hash = ?, must_change_password = 0 WHERE id = ?").run(
    hashPassword(newPassword),
    row.user_id
  );
  db.prepare("UPDATE password_reset_tokens SET used = 1 WHERE token_hash = ?").run(tokenHash);
  return row.username;
}

export function findUsernamesByEmail(email: string): string[] {
  const db = getDb();
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes("@")) {
    throw new Error("Please enter a valid email address.");
  }
  const rows = db
    .prepare("SELECT username FROM users WHERE LOWER(recovery_email) = ? AND role != 'admin'")
    .all(cleanEmail) as { username: string }[];
  return rows.map((r) => r.username);
}

export function adminResetUserPassword(username: string, newPassword: string): void {
  const db = getDb();
  if (newPassword.length < 4) {
    throw new Error("New password must be at least 4 characters.");
  }
  const row = db
    .prepare("SELECT id FROM users WHERE LOWER(username) = LOWER(?)")
    .get(username.trim()) as { id: string } | undefined;
  if (!row) {
    throw new Error("User not found.");
  }
  db.prepare("UPDATE users SET password_hash = ?, must_change_password = 0 WHERE id = ?").run(
    hashPassword(newPassword),
    row.id
  );
}

export function updateRecoveryEmail(userId: string, recoveryEmail: string): AuthUser {
  const db = getDb();
  const cleanEmail = recoveryEmail.trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes("@")) {
    throw new Error("Enter a valid recovery email address.");
  }
  db.prepare("UPDATE users SET recovery_email = ? WHERE id = ?").run(cleanEmail, userId);
  return getUserById(userId)!;
}

export function saveFeedback(opts: {
  category: "feedback" | "brand_collab" | "bug";
  name: string;
  email: string;
  message: string;
}): FeedbackEntry {
  const db = getDb();
  if (!opts.name.trim() || !opts.email.trim() || !opts.message.trim()) {
    throw new Error("Name, email, and message are required.");
  }
  const entry: FeedbackEntry = {
    id: `fb-${crypto.randomUUID().slice(0, 10)}`,
    category: opts.category,
    name: opts.name.trim(),
    email: opts.email.trim(),
    message: opts.message.trim(),
    createdAt: new Date().toISOString(),
  };
  db.prepare(
    `INSERT INTO feedbacks (id, category, name, email, message, created_at) VALUES (?, ?, ?, ?, ?, ?)`
  ).run(entry.id, entry.category, entry.name, entry.email, entry.message, entry.createdAt);
  return entry;
}

export function changeUserPassword(
  userId: string,
  oldPassword: string,
  newPassword: string,
  verifyFn: (pw: string, hash: string) => boolean
): AuthUser {
  const db = getDb();
  const row = db.prepare("SELECT * FROM users WHERE id = ?").get(userId) as
    | Record<string, unknown>
    | undefined;
  if (!row) throw new Error("User not found");
  if (!verifyFn(oldPassword, String(row.password_hash))) {
    throw new Error("Current password is incorrect.");
  }
  if (newPassword.length < 4) {
    throw new Error("New password must be at least 4 characters.");
  }
  db.prepare("UPDATE users SET password_hash = ?, must_change_password = 0 WHERE id = ?").run(
    hashPassword(newPassword),
    userId
  );
  return getUserById(userId)!;
}

export function getTestById(testId: string): MockTest | null {
  const db = getDb();
  const r = db.prepare("SELECT * FROM tests WHERE id = ?").get(testId) as
    | Record<string, unknown>
    | undefined;
  if (!r) return null;
  return {
    id: String(r.id),
    ownerUserId: r.owner_user_id ? String(r.owner_user_id) : null,
    kind: r.kind as "full" | "subject",
    category: r.category as MockTest["category"],
    subject: r.subject as SubjectCode | "ALL",
    title: String(r.title),
    subtitle: String(r.subtitle),
    source: r.source as MockTest["source"],
    sourceLabel: r.source_label ? String(r.source_label) : undefined,
    durationMinutes: Number(r.duration_minutes),
    totalMarks: Number(r.total_marks),
    questions: JSON.parse(String(r.questions_json)) as Question[],
    createdAt: String(r.created_at),
  };
}

export function getLeaderboardForTest(testId: string): LeaderboardEntry[] {
  const db = getDb();
  // Best attempt per user on this test (highest score, then higher accuracy, then lower time)
  const rows = db
    .prepare(
      `SELECT a.user_id, u.username, u.display_name, a.score, a.total_marks, a.accuracy, a.time_spent_seconds, a.submitted_at
       FROM attempts a
       JOIN users u ON u.id = a.user_id
       WHERE a.test_id = ?
       ORDER BY a.score DESC, a.accuracy DESC, a.time_spent_seconds ASC`
    )
    .all(testId) as Record<string, unknown>[];

  const seenUsers = new Set<string>();
  const entries: LeaderboardEntry[] = [];
  for (const r of rows) {
    const uid = String(r.user_id);
    if (seenUsers.has(uid)) continue;
    seenUsers.add(uid);
    entries.push({
      rank: entries.length + 1,
      userId: uid,
      username: String(r.username),
      displayName: String(r.display_name),
      score: round2(Number(r.score)),
      totalMarks: Number(r.total_marks),
      accuracy: round2(Number(r.accuracy)),
      timeSpentSeconds: Number(r.time_spent_seconds),
      submittedAt: String(r.submitted_at),
    });
  }
  return entries;
}

export function getRankMapForUser(userId: string): Record<string, { rank: number; totalUsers: number; bestScore: number }> {
  const db = getDb();
  const testIds = db
    .prepare("SELECT DISTINCT test_id FROM attempts WHERE user_id = ?")
    .all(userId) as { test_id: string }[];
  const out: Record<string, { rank: number; totalUsers: number; bestScore: number }> = {};
  for (const row of testIds) {
    const lb = getLeaderboardForTest(row.test_id);
    const mine = lb.find((e) => e.userId === userId);
    if (mine) {
      out[row.test_id] = {
        rank: mine.rank,
        totalUsers: lb.length,
        bestScore: mine.score,
      };
    }
  }
  return out;
}

export function getBootstrapData(userId: string | null): PortalDatabase {
  const db = getDb();
  const user = userId ? getUserById(userId) : null;

  const testRows = db
    .prepare(
      `SELECT * FROM tests WHERE owner_user_id IS NULL OR owner_user_id = ? ORDER BY created_at ASC`
    )
    .all(userId ?? "__guest__") as Record<string, unknown>[];

  const tests: MockTest[] = testRows.map((r) => ({
    id: String(r.id),
    ownerUserId: r.owner_user_id ? String(r.owner_user_id) : null,
    kind: r.kind as "full" | "subject",
    category: r.category as MockTest["category"],
    subject: r.subject as SubjectCode | "ALL",
    title: String(r.title),
    subtitle: String(r.subtitle),
    source: r.source as MockTest["source"],
    sourceLabel: r.source_label ? String(r.source_label) : undefined,
    durationMinutes: Number(r.duration_minutes),
    totalMarks: Number(r.total_marks),
    questions: JSON.parse(String(r.questions_json)) as Question[],
    createdAt: String(r.created_at),
  }));

  let attempts: TestAttempt[] = [];
  let mistakes: MistakeItem[] = [];
  let ranksByTestId: Record<string, { rank: number; totalUsers: number; bestScore: number }> = {};

  if (userId) {
    ranksByTestId = getRankMapForUser(userId);
    const attRows = db
      .prepare("SELECT * FROM attempts WHERE user_id = ? ORDER BY submitted_at ASC")
      .all(userId) as Record<string, unknown>[];

    attempts = attRows.map((r) => {
      const testId = String(r.test_id);
      const rk = ranksByTestId[testId];
      return {
        id: String(r.id),
        userId: String(r.user_id),
        username: user?.username,
        testId,
        testTitle: String(r.test_title),
        kind: r.kind as "full" | "subject",
        category: r.category as MockTest["category"],
        subject: r.subject as SubjectCode | "ALL",
        origin: r.origin as "imported" | "user",
        sourceLabel: r.source_label ? String(r.source_label) : undefined,
        startedAt: String(r.started_at),
        submittedAt: String(r.submitted_at),
        timeSpentSeconds: Number(r.time_spent_seconds),
        responses: JSON.parse(String(r.responses_json)),
        summary: JSON.parse(String(r.summary_json)),
        rank: rk?.rank,
        totalAttemptedUsers: rk?.totalUsers,
      };
    });

    const mistakeRows = db
      .prepare("SELECT * FROM mistakes WHERE user_id = ? ORDER BY last_wrong_at DESC")
      .all(userId) as Record<string, unknown>[];

    mistakes = mistakeRows.map((r) => ({
      questionKey: String(r.question_key),
      questionId: String(r.question_id),
      testId: String(r.test_id),
      testTitle: String(r.test_title),
      subject: r.subject as SubjectCode,
      topic: String(r.topic),
      marks: Number(r.marks) as 1 | 2,
      status: r.status as "active" | "rectified",
      wrongCount: Number(r.wrong_count),
      lastWrongAt: String(r.last_wrong_at),
      rectifiedAt: r.rectified_at ? String(r.rectified_at) : undefined,
      question: JSON.parse(String(r.question_json)) as Question,
    }));
  }

  return { user, tests, attempts, mistakes, ranksByTestId };
}

export function saveNewTest(test: MockTest): void {
  const db = getDb();
  insertTestRow(db, test);
}

export function saveNewAttempt(userId: string, test: MockTest, attempt: TestAttempt): TestAttempt {
  const db = getDb();
  insertAttemptRow(db, userId, test, attempt);
  const lb = getLeaderboardForTest(test.id);
  const mine = lb.find((e) => e.userId === userId);
  return {
    ...attempt,
    rank: mine?.rank,
    totalAttemptedUsers: lb.length,
  };
}

export function getActiveMistakesForUser(
  userId: string,
  subjectFilter?: SubjectCode | "ALL",
  includeRectified = false
): MistakeItem[] {
  const db = getDb();
  const rows = db
    .prepare("SELECT * FROM mistakes WHERE user_id = ? ORDER BY wrong_count DESC, last_wrong_at DESC")
    .all(userId) as Record<string, unknown>[];

  return rows
    .filter((r) => (includeRectified ? true : r.status === "active"))
    .filter((r) => (!subjectFilter || subjectFilter === "ALL" ? true : r.subject === subjectFilter))
    .map((r) => ({
      questionKey: String(r.question_key),
      questionId: String(r.question_id),
      testId: String(r.test_id),
      testTitle: String(r.test_title),
      subject: r.subject as SubjectCode,
      topic: String(r.topic),
      marks: Number(r.marks) as 1 | 2,
      status: r.status as "active" | "rectified",
      wrongCount: Number(r.wrong_count),
      lastWrongAt: String(r.last_wrong_at),
      rectifiedAt: r.rectified_at ? String(r.rectified_at) : undefined,
      question: JSON.parse(String(r.question_json)) as Question,
    }));
}

export function checkAndIncrementAiQuota(userId: string): { allowed: boolean; remaining: number } {
  const db = getDb();
  const user = getUserById(userId);
  if (!user) return { allowed: false, remaining: 0 };
  if (user.aiDailyLimit < 0) return { allowed: true, remaining: -1 };

  const today = new Date().toISOString().slice(0, 10);
  const row = db
    .prepare("SELECT count FROM ai_usage WHERE user_id = ? AND usage_date = ?")
    .get(userId, today) as { count: number } | undefined;
  const used = row?.count ?? 0;
  if (used >= user.aiDailyLimit) {
    return { allowed: false, remaining: 0 };
  }
  db.prepare(
    `INSERT INTO ai_usage (user_id, usage_date, count) VALUES (?, ?, 1)
     ON CONFLICT(user_id, usage_date) DO UPDATE SET count = ai_usage.count + 1`
  ).run(userId, today);
  return { allowed: true, remaining: user.aiDailyLimit - (used + 1) };
}

export function recordSessionHeartbeat(opts: {
  sessionId: string;
  visitorId: string;
  userId: string | null;
  deltaSeconds: number;
  activeTab?: string;
}): void {
  const db = getDb();
  const now = new Date().toISOString();
  const visitDate = now.slice(0, 10);
  const safeDelta = Math.min(120, Math.max(0, Math.round(opts.deltaSeconds)));
  db.prepare(
    `INSERT INTO analytics_sessions (session_id, visitor_id, user_id, visit_date, started_at, last_seen_at, duration_seconds, active_tab)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(session_id) DO UPDATE SET
       user_id = COALESCE(excluded.user_id, analytics_sessions.user_id),
       last_seen_at = excluded.last_seen_at,
       duration_seconds = analytics_sessions.duration_seconds + excluded.duration_seconds,
       active_tab = COALESCE(excluded.active_tab, analytics_sessions.active_tab)`
  ).run(
    opts.sessionId,
    opts.visitorId,
    opts.userId,
    visitDate,
    now,
    now,
    safeDelta,
    opts.activeTab ?? null
  );
}

export function getAdminAnalytics(): AdminAnalytics {
  const db = getDb();
  const today = new Date();
  const isoDay = (offsetDays: number) =>
    new Date(today.getTime() - offsetDays * 86400 * 1000).toISOString().slice(0, 10);

  const d1 = isoDay(0);
  const d7 = isoDay(6);
  const d30 = isoDay(29);

  const totalUsers = (db.prepare("SELECT COUNT(*) as c FROM users WHERE role = 'user'").get() as { c: number }).c;
  const totalUniqueVisitors = (
    db.prepare("SELECT COUNT(DISTINCT visitor_id) as c FROM analytics_sessions").get() as { c: number }
  ).c;
  const dau = (
    db.prepare("SELECT COUNT(DISTINCT visitor_id) as c FROM analytics_sessions WHERE visit_date = ?").get(d1) as { c: number }
  ).c;
  const wau = (
    db.prepare("SELECT COUNT(DISTINCT visitor_id) as c FROM analytics_sessions WHERE visit_date >= ?").get(d7) as { c: number }
  ).c;
  const mau = (
    db.prepare("SELECT COUNT(DISTINCT visitor_id) as c FROM analytics_sessions WHERE visit_date >= ?").get(d30) as { c: number }
  ).c;

  const durStats = db
    .prepare(
      "SELECT AVG(duration_seconds) as avg_sec, SUM(duration_seconds) as sum_sec FROM analytics_sessions WHERE duration_seconds > 0"
    )
    .get() as { avg_sec: number | null; sum_sec: number | null };

  const attStats = db
    .prepare(
      `SELECT
        COUNT(*) as total,
        SUM(CASE WHEN category = 'full' THEN 1 ELSE 0 END) as full_c,
        SUM(CASE WHEN category IN ('subject', 'repeated') THEN 1 ELSE 0 END) as subj_c,
        SUM(CASE WHEN category = 'mistake' THEN 1 ELSE 0 END) as mistake_c
       FROM attempts`
    )
    .get() as Record<string, number | null>;

  const popularTests = (
    db
      .prepare(
        `SELECT test_id as testId, test_title as title, COUNT(*) as attempts, ROUND(AVG(score), 2) as avgScore
         FROM attempts GROUP BY test_id ORDER BY attempts DESC LIMIT 8`
      )
      .all() as { testId: string; title: string; attempts: number; avgScore: number }[]
  );

  const popularSubjects = (
    db
      .prepare(
        `SELECT subject, COUNT(*) as attempts FROM attempts WHERE subject != 'ALL' GROUP BY subject ORDER BY attempts DESC`
      )
      .all() as { subject: string; attempts: number }[]
  );

  const dailyTraffic: AdminAnalytics["dailyTraffic"] = [];
  for (let i = 13; i >= 0; i--) {
    const dt = isoDay(i);
    const sRow = db
      .prepare(
        `SELECT COUNT(DISTINCT visitor_id) as visitors, AVG(duration_seconds) as avgSec
         FROM analytics_sessions WHERE visit_date = ?`
      )
      .get(dt) as { visitors: number; avgSec: number | null };
    const aRow = db
      .prepare(`SELECT COUNT(*) as c FROM attempts WHERE substr(submitted_at, 1, 10) = ?`)
      .get(dt) as { c: number };
    dailyTraffic.push({
      date: dt,
      visitors: sRow.visitors || 0,
      attempts: aRow.c || 0,
      avgMinutes: Math.round(((sRow.avgSec || 0) / 60) * 10) / 10,
    });
  }

  const recentUsers = (
    db
      .prepare(
        `SELECT u.username, u.display_name as displayName, u.role,
          (SELECT COUNT(*) FROM attempts a WHERE a.user_id = u.id) as attemptsCount,
          COALESCE((SELECT MAX(last_seen_at) FROM analytics_sessions s WHERE s.user_id = u.id), u.created_at) as lastActiveAt
         FROM users u
         ORDER BY lastActiveAt DESC LIMIT 12`
      )
      .all() as AdminAnalytics["recentUsers"]
  );

  const feedbacks = db
    .prepare(
      `SELECT id, category, name, email, message, created_at as createdAt
       FROM feedbacks ORDER BY created_at DESC LIMIT 30`
    )
    .all() as unknown as FeedbackEntry[];

  return {
    totalUsers,
    totalUniqueVisitors,
    dau,
    wau,
    mau,
    avgSessionMinutes: Math.round(((durStats.avg_sec || 0) / 60) * 10) / 10,
    totalStudyHours: Math.round(((durStats.sum_sec || 0) / 3600) * 10) / 10,
    totalAttempts: attStats.total || 0,
    fullAttempts: attStats.full_c || 0,
    subjectAttempts: attStats.subj_c || 0,
    mistakeAttempts: attStats.mistake_c || 0,
    popularTests,
    popularSubjects,
    dailyTraffic,
    recentUsers,
    feedbacks,
  };
}

export function deleteTestById(testId: string, userId: string, isAdmin: boolean): boolean {
  const db = getDb();
  const t = getTestById(testId);
  if (!t) return false;
  if (!isAdmin && t.ownerUserId !== userId) return false;
  db.prepare("DELETE FROM tests WHERE id = ?").run(testId);
  return true;
}

export function resetPortalDatabase(): void {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
  if (fs.existsSync(DB_PATH)) fs.unlinkSync(DB_PATH);
  getDb();
}
