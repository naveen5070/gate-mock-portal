import crypto from "node:crypto";
import { Pool, type PoolClient } from "pg";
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

let pool: Pool | null = null;

function getPool(): Pool {
  const connectionString = process.env.DATABASE_URL?.trim();
  if (!connectionString) {
    throw new Error("DATABASE_URL is required to use Neon/Postgres persistence.");
  }
  if (!pool) {
    pool = new Pool({ connectionString });
    pool.on("error", (error) => {
      console.error("Unexpected PostgreSQL pool error:", error);
    });
  }
  return pool;
}

function parseJson<T>(value: unknown): T {
  return (typeof value === "string" ? JSON.parse(value) : value) as T;
}

const schemaSql = `
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT UNIQUE NOT NULL,
    display_name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'user',
    recovery_email TEXT,
    must_change_password SMALLINT NOT NULL DEFAULT 0,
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
    test_json JSONB NOT NULL,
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
    score DOUBLE PRECISION NOT NULL,
    total_marks INTEGER NOT NULL,
    accuracy DOUBLE PRECISION NOT NULL,
    time_spent_seconds INTEGER NOT NULL,
    started_at TEXT NOT NULL,
    submitted_at TEXT NOT NULL,
    attempt_json JSONB NOT NULL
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
    mistake_json JSONB NOT NULL,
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
    expires_at BIGINT NOT NULL,
    used BOOLEAN NOT NULL DEFAULT FALSE
  );
  CREATE INDEX IF NOT EXISTS attempts_user_submitted_idx ON attempts (user_id, submitted_at);
  CREATE INDEX IF NOT EXISTS attempts_test_score_idx ON attempts (test_id, score DESC, accuracy DESC);
  CREATE INDEX IF NOT EXISTS mistakes_user_status_idx ON mistakes (user_id, status);
  CREATE INDEX IF NOT EXISTS sessions_visit_date_idx ON analytics_sessions (visit_date);
`;

async function insertTestRow(client: PoolClient, test: MockTest): Promise<void> {
  await client.query(
    `INSERT INTO tests (
      id, owner_user_id, kind, category, subject, title, subtitle, source, source_label,
      duration_minutes, total_marks, test_json, created_at
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::jsonb, $13)
    ON CONFLICT (id) DO UPDATE SET
      owner_user_id = EXCLUDED.owner_user_id,
      kind = EXCLUDED.kind,
      category = EXCLUDED.category,
      subject = EXCLUDED.subject,
      title = EXCLUDED.title,
      subtitle = EXCLUDED.subtitle,
      source = EXCLUDED.source,
      source_label = EXCLUDED.source_label,
      duration_minutes = EXCLUDED.duration_minutes,
      total_marks = EXCLUDED.total_marks,
      test_json = EXCLUDED.test_json,
      created_at = EXCLUDED.created_at`,
    [
      test.id,
      test.ownerUserId ?? null,
      test.kind,
      test.category ?? (test.kind === "full" ? "full" : "subject"),
      test.subject,
      test.title,
      test.subtitle,
      test.source,
      test.sourceLabel ?? null,
      test.durationMinutes,
      test.totalMarks,
      JSON.stringify(test),
      test.createdAt,
    ]
  );
}

function questionCanonicalKey(question: Question): string {
  const normalized = `${question.subject}:${question.prompt.trim().toLowerCase().slice(0, 160)}`;
  return crypto.createHash("sha1").update(normalized).digest("hex").slice(0, 16);
}

async function syncMistakesForAttempt(
  client: PoolClient,
  userId: string,
  test: MockTest,
  attempt: TestAttempt
): Promise<void> {
  const questionById = new Map(test.questions.map((question) => [question.id, question]));

  for (const result of attempt.summary.questionResults) {
    const question = questionById.get(result.questionId);
    if (!question || question.isWorkedExample) continue;

    const questionKey = questionCanonicalKey(question);
    if (result.outcome === "wrong") {
      const current = await client.query(
        "SELECT mistake_json FROM mistakes WHERE user_id = $1 AND question_key = $2 FOR UPDATE",
        [userId, questionKey]
      );
      const previous = current.rows[0]
        ? parseJson<MistakeItem>(current.rows[0].mistake_json)
        : null;
      const mistake: MistakeItem = {
        questionKey,
        questionId: question.id,
        testId: test.id,
        testTitle: test.title,
        subject: question.subject,
        topic: question.topic,
        marks: question.marks,
        status: "active",
        wrongCount: (previous?.wrongCount ?? 0) + 1,
        lastWrongAt: attempt.submittedAt,
        question,
      };
      await client.query(
        `INSERT INTO mistakes (
          user_id, question_key, question_id, test_id, test_title, subject, topic, marks,
          status, wrong_count, last_wrong_at, rectified_at, mistake_json
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'active', $9, $10, NULL, $11::jsonb)
        ON CONFLICT (user_id, question_key) DO UPDATE SET
          question_id = EXCLUDED.question_id,
          test_id = EXCLUDED.test_id,
          test_title = EXCLUDED.test_title,
          subject = EXCLUDED.subject,
          topic = EXCLUDED.topic,
          marks = EXCLUDED.marks,
          status = 'active',
          wrong_count = EXCLUDED.wrong_count,
          last_wrong_at = EXCLUDED.last_wrong_at,
          rectified_at = NULL,
          mistake_json = EXCLUDED.mistake_json`,
        [
          userId,
          questionKey,
          question.id,
          test.id,
          test.title,
          question.subject,
          question.topic,
          question.marks,
          mistake.wrongCount,
          attempt.submittedAt,
          JSON.stringify(mistake),
        ]
      );
    } else if (result.outcome === "correct") {
      const current = await client.query(
        `SELECT mistake_json FROM mistakes
         WHERE user_id = $1 AND question_key = $2 AND status = 'active'
         FOR UPDATE`,
        [userId, questionKey]
      );
      if (!current.rows[0]) continue;
      const mistake = {
        ...parseJson<MistakeItem>(current.rows[0].mistake_json),
        status: "rectified" as const,
        rectifiedAt: attempt.submittedAt,
      };
      await client.query(
        `UPDATE mistakes
         SET status = 'rectified', rectified_at = $3, mistake_json = $4::jsonb
         WHERE user_id = $1 AND question_key = $2`,
        [userId, questionKey, attempt.submittedAt, JSON.stringify(mistake)]
      );
    }
  }
}

async function insertAttemptRow(
  client: PoolClient,
  userId: string,
  test: MockTest,
  attempt: TestAttempt
): Promise<void> {
  const storedAttempt = { ...attempt, userId };
  await client.query(
    `INSERT INTO attempts (
      id, user_id, test_id, test_title, kind, category, subject, origin, source_label,
      score, total_marks, accuracy, time_spent_seconds, started_at, submitted_at, attempt_json
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16::jsonb)
    ON CONFLICT (id) DO UPDATE SET
      user_id = EXCLUDED.user_id,
      test_id = EXCLUDED.test_id,
      test_title = EXCLUDED.test_title,
      kind = EXCLUDED.kind,
      category = EXCLUDED.category,
      subject = EXCLUDED.subject,
      origin = EXCLUDED.origin,
      source_label = EXCLUDED.source_label,
      score = EXCLUDED.score,
      total_marks = EXCLUDED.total_marks,
      accuracy = EXCLUDED.accuracy,
      time_spent_seconds = EXCLUDED.time_spent_seconds,
      started_at = EXCLUDED.started_at,
      submitted_at = EXCLUDED.submitted_at,
      attempt_json = EXCLUDED.attempt_json`,
    [
      attempt.id,
      userId,
      attempt.testId,
      attempt.testTitle,
      attempt.kind,
      attempt.category ?? test.category ?? (attempt.kind === "full" ? "full" : "subject"),
      attempt.subject,
      attempt.origin,
      attempt.sourceLabel ?? null,
      attempt.summary.obtainedMarks,
      attempt.summary.totalMarks,
      attempt.summary.accuracy,
      attempt.timeSpentSeconds,
      attempt.startedAt,
      attempt.submittedAt,
      JSON.stringify(storedAttempt),
    ]
  );
  await syncMistakesForAttempt(client, userId, test, attempt);
}

async function seedDatabase(client: PoolClient): Promise<void> {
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
  await client.query(
    `INSERT INTO users (
      id, username, display_name, password_hash, role, recovery_email,
      must_change_password, ai_daily_limit, created_at
    ) VALUES
      ($1, 'naveen5070', 'Naveen Kumar', $2, 'user', $3, 0, -1, $4),
      ('user-admin', 'admin', 'Portal Administrator', $5, 'admin', NULL, 1, -1, $4)`,
    [
      "user-naveen5070",
      hashPassword(ownerPassword),
      process.env.OWNER_RECOVERY_EMAIL?.trim().toLowerCase() || null,
      now,
      hashPassword(adminPassword),
    ]
  );

  const seed = createSeedDatabase();
  const testById = new Map<string, MockTest>();
  for (const test of seed.tests) {
    await insertTestRow(client, test);
    testById.set(test.id, test);
  }
  for (const attempt of seed.attempts) {
    const test = testById.get(attempt.testId);
    if (test) await insertAttemptRow(client, "user-naveen5070", test, attempt);
  }
}

async function syncPublicUnattemptedTests(client: PoolClient): Promise<void> {
  const seed = createSeedDatabase();
  const attemptedRes = await client.query<{ test_id: string }>(
    "SELECT DISTINCT test_id FROM attempts WHERE user_id NOT LIKE 'peer-%'"
  );
  const attemptedIds = new Set(attemptedRes.rows.map((r) => String(r.test_id)));

  for (const test of seed.tests) {
    if (test.ownerUserId) continue;
    if (attemptedIds.has(test.id)) continue;
    await client.query(
      `INSERT INTO tests (
        id, owner_user_id, kind, category, subject, title, subtitle, source, source_label,
        duration_minutes, total_marks, test_json, created_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::jsonb, $13)
      ON CONFLICT (id) DO UPDATE SET
        kind = EXCLUDED.kind,
        category = EXCLUDED.category,
        subject = EXCLUDED.subject,
        title = EXCLUDED.title,
        subtitle = EXCLUDED.subtitle,
        source = EXCLUDED.source,
        source_label = EXCLUDED.source_label,
        duration_minutes = EXCLUDED.duration_minutes,
        total_marks = EXCLUDED.total_marks,
        test_json = EXCLUDED.test_json,
        created_at = EXCLUDED.created_at
      WHERE tests.owner_user_id IS NULL
        AND NOT EXISTS (
          SELECT 1 FROM attempts
          WHERE attempts.test_id = tests.id
            AND attempts.user_id NOT LIKE 'peer-%'
        )`,
      [
        test.id,
        null,
        test.kind,
        test.category ?? (test.kind === "full" ? "full" : "subject"),
        test.subject,
        test.title,
        test.subtitle,
        test.source,
        test.sourceLabel ?? null,
        test.durationMinutes,
        test.totalMarks,
        JSON.stringify(test),
        test.createdAt,
      ]
    );
  }
}

export async function initializePostgresDatabase(): Promise<void> {
  const db = getPool();
  await db.query(schemaSql);
  const client = await db.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(6705070)");
    const result = await client.query("SELECT COUNT(*)::int AS count FROM users");
    if (Number(result.rows[0].count) > 0) {
      await syncPublicUnattemptedTests(client);
      await client.query("COMMIT");
      return;
    }
    await seedDatabase(client);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function checkPostgresConnection(): Promise<void> {
  await getPool().query("SELECT 1");
}

async function rowToUser(row: Record<string, unknown>): Promise<AuthUser> {
  const today = new Date().toISOString().slice(0, 10);
  const usage = await getPool().query(
    "SELECT count FROM ai_usage WHERE user_id = $1 AND usage_date = $2",
    [String(row.id), today]
  );
  return {
    id: String(row.id),
    username: String(row.username),
    displayName: String(row.display_name),
    role: row.role === "admin" ? "admin" : "user",
    recoveryEmail: row.recovery_email ? String(row.recovery_email) : undefined,
    aiDailyLimit: Number(row.ai_daily_limit),
    aiUsedToday: Number(usage.rows[0]?.count ?? 0),
    mustChangePassword: Number(row.must_change_password) === 1,
    createdAt: String(row.created_at),
  };
}

export async function getUserById(userId: string): Promise<AuthUser | null> {
  const result = await getPool().query("SELECT * FROM users WHERE id = $1", [userId]);
  return result.rows[0] ? rowToUser(result.rows[0]) : null;
}

export async function authenticateUser(
  username: string,
  password: string,
  verifyFn: (password: string, hash: string) => boolean
): Promise<AuthUser | null> {
  const result = await getPool().query(
    "SELECT * FROM users WHERE LOWER(username) = LOWER($1)",
    [username.trim()]
  );
  const row = result.rows[0];
  if (!row || !verifyFn(password, String(row.password_hash))) return null;
  return rowToUser(row);
}

export async function registerUser(opts: {
  username: string;
  displayName: string;
  password: string;
  recoveryEmail?: string;
}): Promise<AuthUser> {
  const cleanUsername = opts.username.trim().toLowerCase();
  if (!/^[a-z0-9_]{3,24}$/.test(cleanUsername)) {
    throw new Error("Username must be 3–24 characters (letters, numbers, underscore).");
  }
  if (opts.password.length < 4) {
    throw new Error("Password must be at least 4 characters.");
  }
  const cleanEmail = opts.recoveryEmail?.trim().toLowerCase() || null;
  const id = `user-${crypto.randomUUID().slice(0, 12)}`;
  try {
    await getPool().query(
      `INSERT INTO users (
        id, username, display_name, password_hash, role, recovery_email,
        must_change_password, ai_daily_limit, created_at
      ) VALUES ($1, $2, $3, $4, 'user', $5, 0, 5, $6)`,
      [
        id,
        cleanUsername,
        opts.displayName.trim() || cleanUsername,
        hashPassword(opts.password),
        cleanEmail,
        new Date().toISOString(),
      ]
    );
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "23505") {
      throw new Error("That username is already taken.");
    }
    throw error;
  }
  const user = await getUserById(id);
  if (!user) throw new Error("Registered account could not be loaded.");
  return user;
}

export async function createPasswordResetToken(email: string): Promise<{
  token: string;
  username: string;
  email: string;
} | null> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes("@")) {
    throw new Error("Please enter a valid email address.");
  }
  const user = await getPool().query(
    `SELECT id, username, role, recovery_email FROM users
     WHERE LOWER(recovery_email) = $1 AND role != 'admin' LIMIT 1`,
    [cleanEmail]
  );
  const row = user.rows[0];
  if (!row) return null;

  const rawToken = crypto.randomBytes(24).toString("base64url");
  const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
  const expiresAt = Date.now() + 15 * 60 * 1000;
  await getPool().query(
    `INSERT INTO password_reset_tokens (token_hash, user_id, expires_at, used)
     VALUES ($1, $2, $3, FALSE)`,
    [tokenHash, row.id, expiresAt]
  );
  return { token: rawToken, username: String(row.username), email: String(row.recovery_email) };
}

export async function verifyResetTokenInfo(
  token: string
): Promise<{ valid: boolean; username?: string }> {
  if (!token) return { valid: false };
  const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
  const result = await getPool().query(
    `SELECT t.expires_at, t.used, u.username
     FROM password_reset_tokens t
     JOIN users u ON u.id = t.user_id
     WHERE t.token_hash = $1`,
    [tokenHash]
  );
  const row = result.rows[0];
  if (!row || row.used || Date.now() > Number(row.expires_at)) return { valid: false };
  return { valid: true, username: String(row.username) };
}

export async function consumeResetTokenAndUpdatePassword(
  token: string,
  newPassword: string
): Promise<string> {
  if (!token) throw new Error("Invalid or missing reset link.");
  if (newPassword.length < 4) throw new Error("New password must be at least 4 characters.");
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    const result = await client.query(
      `SELECT t.user_id, t.expires_at, t.used, u.username
       FROM password_reset_tokens t
       JOIN users u ON u.id = t.user_id
       WHERE t.token_hash = $1
       FOR UPDATE OF t`,
      [tokenHash]
    );
    const row = result.rows[0];
    if (!row || row.used || Date.now() > Number(row.expires_at)) {
      throw new Error("This password reset link has expired or already been used.");
    }
    await client.query(
      "UPDATE users SET password_hash = $1, must_change_password = 0 WHERE id = $2",
      [hashPassword(newPassword), row.user_id]
    );
    await client.query(
      "UPDATE password_reset_tokens SET used = TRUE WHERE token_hash = $1",
      [tokenHash]
    );
    await client.query("COMMIT");
    return String(row.username);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function findUsernamesByEmail(email: string): Promise<string[]> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes("@")) {
    throw new Error("Please enter a valid email address.");
  }
  const result = await getPool().query(
    "SELECT username FROM users WHERE LOWER(recovery_email) = $1 AND role != 'admin'",
    [cleanEmail]
  );
  return result.rows.map((row) => String(row.username));
}

export async function adminResetUserPassword(username: string, newPassword: string): Promise<void> {
  if (newPassword.length < 4) throw new Error("New password must be at least 4 characters.");
  const result = await getPool().query(
    `UPDATE users SET password_hash = $1, must_change_password = 0
     WHERE LOWER(username) = LOWER($2) RETURNING id`,
    [hashPassword(newPassword), username.trim()]
  );
  if (result.rowCount === 0) throw new Error("User not found.");
}

export async function updateRecoveryEmail(
  userId: string,
  recoveryEmail: string
): Promise<AuthUser> {
  const cleanEmail = recoveryEmail.trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes("@")) {
    throw new Error("Enter a valid recovery email address.");
  }
  await getPool().query("UPDATE users SET recovery_email = $1 WHERE id = $2", [cleanEmail, userId]);
  const user = await getUserById(userId);
  if (!user) throw new Error("User not found.");
  return user;
}

export async function saveFeedback(opts: {
  category: "feedback" | "brand_collab" | "bug";
  name: string;
  email: string;
  message: string;
}): Promise<FeedbackEntry> {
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
  await getPool().query(
    `INSERT INTO feedbacks (id, category, name, email, message, created_at)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [entry.id, entry.category, entry.name, entry.email, entry.message, entry.createdAt]
  );
  return entry;
}

export async function changeUserPassword(
  userId: string,
  oldPassword: string,
  newPassword: string,
  verifyFn: (password: string, hash: string) => boolean
): Promise<AuthUser> {
  const result = await getPool().query("SELECT * FROM users WHERE id = $1", [userId]);
  const row = result.rows[0];
  if (!row) throw new Error("User not found");
  if (!verifyFn(oldPassword, String(row.password_hash))) {
    throw new Error("Current password is incorrect.");
  }
  if (newPassword.length < 4) throw new Error("New password must be at least 4 characters.");
  await getPool().query(
    "UPDATE users SET password_hash = $1, must_change_password = 0 WHERE id = $2",
    [hashPassword(newPassword), userId]
  );
  const user = await getUserById(userId);
  if (!user) throw new Error("User not found");
  return user;
}

function rowToTest(row: Record<string, unknown>): MockTest {
  return parseJson<MockTest>(row.test_json);
}

export async function getTestById(testId: string): Promise<MockTest | null> {
  const result = await getPool().query("SELECT test_json FROM tests WHERE id = $1", [testId]);
  return result.rows[0] ? rowToTest(result.rows[0]) : null;
}

export async function getLeaderboardForTest(testId: string): Promise<LeaderboardEntry[]> {
  const result = await getPool().query(
    `SELECT * FROM (
       SELECT DISTINCT ON (a.user_id)
         a.user_id, u.username, u.display_name, a.score, a.total_marks,
         a.accuracy, a.time_spent_seconds, a.submitted_at
       FROM attempts a
       JOIN users u ON u.id = a.user_id
       WHERE a.test_id = $1
       ORDER BY a.user_id, a.score DESC, a.accuracy DESC, a.time_spent_seconds ASC
     ) best
     ORDER BY score DESC, accuracy DESC, time_spent_seconds ASC`,
    [testId]
  );
  return result.rows.map((row, index) => ({
    rank: index + 1,
    userId: String(row.user_id),
    username: String(row.username),
    displayName: String(row.display_name),
    score: round2(Number(row.score)),
    totalMarks: Number(row.total_marks),
    accuracy: round2(Number(row.accuracy)),
    timeSpentSeconds: Number(row.time_spent_seconds),
    submittedAt: String(row.submitted_at),
  }));
}

async function getRankMapForUser(
  userId: string
): Promise<Record<string, { rank: number; totalUsers: number; bestScore: number }>> {
  const result = await getPool().query(
    "SELECT DISTINCT test_id FROM attempts WHERE user_id = $1",
    [userId]
  );
  const entries = await Promise.all(
    result.rows.map(async (row) => {
      const testId = String(row.test_id);
      const leaderboard = await getLeaderboardForTest(testId);
      const mine = leaderboard.find((entry) => entry.userId === userId);
      return mine
        ? [testId, { rank: mine.rank, totalUsers: leaderboard.length, bestScore: mine.score }] as const
        : null;
    })
  );
  return Object.fromEntries(entries.filter((entry) => entry !== null));
}

export async function getBootstrapData(userId: string | null): Promise<PortalDatabase> {
  const db = getPool();
  const user = userId ? await getUserById(userId) : null;
  const testResult = await db.query(
    `SELECT test_json FROM tests
     WHERE owner_user_id IS NULL OR owner_user_id = $1
     ORDER BY created_at ASC`,
    [userId ?? "__guest__"]
  );
  const tests = testResult.rows.map(rowToTest);
  if (!userId) return { user: null, tests, attempts: [], mistakes: [], ranksByTestId: {} };

  const [rankMap, attemptResult, mistakeResult] = await Promise.all([
    getRankMapForUser(userId),
    db.query(
      "SELECT attempt_json, test_id FROM attempts WHERE user_id = $1 ORDER BY submitted_at ASC",
      [userId]
    ),
    db.query(
      "SELECT mistake_json FROM mistakes WHERE user_id = $1 ORDER BY last_wrong_at DESC",
      [userId]
    ),
  ]);
  const attempts = attemptResult.rows.map((row) => {
    const attempt = parseJson<TestAttempt>(row.attempt_json);
    const rank = rankMap[String(row.test_id)];
    return {
      ...attempt,
      userId,
      username: user?.username,
      rank: rank?.rank,
      totalAttemptedUsers: rank?.totalUsers,
    };
  });
  const mistakes = mistakeResult.rows.map((row) => parseJson<MistakeItem>(row.mistake_json));
  return { user, tests, attempts, mistakes, ranksByTestId: rankMap };
}

export async function saveNewTest(test: MockTest): Promise<void> {
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    await insertTestRow(client, test);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function saveNewAttempt(
  userId: string,
  test: MockTest,
  attempt: TestAttempt
): Promise<TestAttempt> {
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    await insertAttemptRow(client, userId, test, attempt);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
  const leaderboard = await getLeaderboardForTest(test.id);
  const mine = leaderboard.find((entry) => entry.userId === userId);
  return { ...attempt, userId, rank: mine?.rank, totalAttemptedUsers: leaderboard.length };
}

export async function getActiveMistakesForUser(
  userId: string,
  subjectFilter?: SubjectCode | "ALL",
  includeRectified = false
): Promise<MistakeItem[]> {
  const filters = ["user_id = $1"];
  const values: (string | boolean)[] = [userId];
  if (!includeRectified) filters.push("status = 'active'");
  if (subjectFilter && subjectFilter !== "ALL") {
    values.push(subjectFilter);
    filters.push(`subject = $${values.length}`);
  }
  const result = await getPool().query(
    `SELECT mistake_json FROM mistakes WHERE ${filters.join(" AND ")}
     ORDER BY wrong_count DESC, last_wrong_at DESC`,
    values
  );
  return result.rows.map((row) => parseJson<MistakeItem>(row.mistake_json));
}

export async function checkAndIncrementAiQuota(
  userId: string
): Promise<{ allowed: boolean; remaining: number }> {
  const user = await getUserById(userId);
  if (!user) return { allowed: false, remaining: 0 };
  if (user.aiDailyLimit < 0) return { allowed: true, remaining: -1 };
  if (user.aiDailyLimit === 0) return { allowed: false, remaining: 0 };

  const today = new Date().toISOString().slice(0, 10);
  const result = await getPool().query(
    `INSERT INTO ai_usage (user_id, usage_date, count) VALUES ($1, $2, 1)
     ON CONFLICT (user_id, usage_date) DO UPDATE
     SET count = ai_usage.count + 1
     WHERE ai_usage.count < $3
     RETURNING count`,
    [userId, today, user.aiDailyLimit]
  );
  if (!result.rows[0]) return { allowed: false, remaining: 0 };
  const used = Number(result.rows[0].count);
  return { allowed: true, remaining: Math.max(0, user.aiDailyLimit - used) };
}

export async function recordSessionHeartbeat(opts: {
  sessionId: string;
  visitorId: string;
  userId: string | null;
  deltaSeconds: number;
  activeTab?: string;
}): Promise<void> {
  const now = new Date().toISOString();
  const safeDelta = Math.min(120, Math.max(0, Math.round(opts.deltaSeconds)));
  await getPool().query(
    `INSERT INTO analytics_sessions (
      session_id, visitor_id, user_id, visit_date, started_at, last_seen_at, duration_seconds, active_tab
    ) VALUES ($1, $2, $3, $4, $5, $5, $6, $7)
    ON CONFLICT (session_id) DO UPDATE SET
      user_id = COALESCE(EXCLUDED.user_id, analytics_sessions.user_id),
      last_seen_at = EXCLUDED.last_seen_at,
      duration_seconds = analytics_sessions.duration_seconds + EXCLUDED.duration_seconds,
      active_tab = COALESCE(EXCLUDED.active_tab, analytics_sessions.active_tab)`,
    [
      opts.sessionId,
      opts.visitorId,
      opts.userId,
      now.slice(0, 10),
      now,
      safeDelta,
      opts.activeTab ?? null,
    ]
  );
}

export async function getAdminAnalytics(): Promise<AdminAnalytics> {
  const db = getPool();
  const today = new Date();
  const isoDay = (offset: number) =>
    new Date(today.getTime() - offset * 86400 * 1000).toISOString().slice(0, 10);
  const d1 = isoDay(0);
  const d7 = isoDay(6);
  const d14 = isoDay(13);
  const d30 = isoDay(29);

  const [
    users,
    visitors,
    dailyVisitors,
    weeklyVisitors,
    monthlyVisitors,
    durations,
    attemptStats,
    popularTests,
    popularSubjects,
    sessionsByDay,
    attemptsByDay,
    recentUsers,
    feedbacks,
  ] = await Promise.all([
    db.query("SELECT COUNT(*)::int AS count FROM users WHERE role = 'user'"),
    db.query("SELECT COUNT(DISTINCT visitor_id)::int AS count FROM analytics_sessions"),
    db.query(
      "SELECT COUNT(DISTINCT visitor_id)::int AS count FROM analytics_sessions WHERE visit_date = $1",
      [d1]
    ),
    db.query(
      "SELECT COUNT(DISTINCT visitor_id)::int AS count FROM analytics_sessions WHERE visit_date >= $1",
      [d7]
    ),
    db.query(
      "SELECT COUNT(DISTINCT visitor_id)::int AS count FROM analytics_sessions WHERE visit_date >= $1",
      [d30]
    ),
    db.query(
      `SELECT AVG(duration_seconds) AS avg_sec, SUM(duration_seconds) AS sum_sec
       FROM analytics_sessions WHERE duration_seconds > 0`
    ),
    db.query(
      `SELECT COUNT(*)::int AS total,
        COUNT(*) FILTER (WHERE category = 'full')::int AS full_c,
        COUNT(*) FILTER (WHERE category IN ('subject', 'repeated'))::int AS subject_c,
        COUNT(*) FILTER (WHERE category = 'mistake')::int AS mistake_c
       FROM attempts`
    ),
    db.query(
      `SELECT test_id AS "testId", test_title AS title, COUNT(*)::int AS attempts,
        ROUND(AVG(score)::numeric, 2)::float8 AS "avgScore"
       FROM attempts GROUP BY test_id, test_title ORDER BY attempts DESC LIMIT 8`
    ),
    db.query(
      `SELECT subject, COUNT(*)::int AS attempts FROM attempts
       WHERE subject != 'ALL' GROUP BY subject ORDER BY attempts DESC`
    ),
    db.query(
      `SELECT visit_date, COUNT(DISTINCT visitor_id)::int AS visitors,
        AVG(duration_seconds) AS avg_sec
       FROM analytics_sessions WHERE visit_date >= $1
       GROUP BY visit_date`,
      [d14]
    ),
    db.query(
      `SELECT SUBSTRING(submitted_at FROM 1 FOR 10) AS day, COUNT(*)::int AS count
       FROM attempts WHERE submitted_at >= $1 GROUP BY day`,
      [d14]
    ),
    db.query(
      `SELECT u.username, u.display_name AS "displayName", u.role,
        (SELECT COUNT(*)::int FROM attempts a WHERE a.user_id = u.id) AS "attemptsCount",
        COALESCE(
          (SELECT MAX(last_seen_at) FROM analytics_sessions s WHERE s.user_id = u.id),
          u.created_at
        ) AS "lastActiveAt"
       FROM users u ORDER BY "lastActiveAt" DESC LIMIT 12`
    ),
    db.query(
      `SELECT id, category, name, email, message, created_at AS "createdAt"
       FROM feedbacks ORDER BY created_at DESC LIMIT 30`
    ),
  ]);

  const sessionMap = new Map<string, { visitors: number; avg_sec: number | null }>(
    sessionsByDay.rows.map((row) => [
      String(row.visit_date),
      { visitors: Number(row.visitors), avg_sec: row.avg_sec === null ? null : Number(row.avg_sec) },
    ])
  );
  const attemptMap = new Map<string, number>(
    attemptsByDay.rows.map((row) => [String(row.day), Number(row.count)])
  );
  const dailyTraffic: AdminAnalytics["dailyTraffic"] = [];
  for (let offset = 13; offset >= 0; offset--) {
    const date = isoDay(offset);
    const session = sessionMap.get(date);
    dailyTraffic.push({
      date,
      visitors: session?.visitors ?? 0,
      attempts: attemptMap.get(date) ?? 0,
      avgMinutes: Math.round(((session?.avg_sec ?? 0) / 60) * 10) / 10,
    });
  }

  return {
    totalUsers: Number(users.rows[0].count),
    totalUniqueVisitors: Number(visitors.rows[0].count),
    dau: Number(dailyVisitors.rows[0].count),
    wau: Number(weeklyVisitors.rows[0].count),
    mau: Number(monthlyVisitors.rows[0].count),
    avgSessionMinutes: Math.round(((Number(durations.rows[0].avg_sec) || 0) / 60) * 10) / 10,
    totalStudyHours: Math.round(((Number(durations.rows[0].sum_sec) || 0) / 3600) * 10) / 10,
    totalAttempts: Number(attemptStats.rows[0].total),
    fullAttempts: Number(attemptStats.rows[0].full_c),
    subjectAttempts: Number(attemptStats.rows[0].subject_c),
    mistakeAttempts: Number(attemptStats.rows[0].mistake_c),
    popularTests: popularTests.rows,
    popularSubjects: popularSubjects.rows,
    dailyTraffic,
    recentUsers: recentUsers.rows,
    feedbacks: feedbacks.rows,
  };
}

export async function deleteTestById(
  testId: string,
  userId: string,
  isAdmin: boolean
): Promise<boolean> {
  const test = await getTestById(testId);
  if (!test || (!isAdmin && test.ownerUserId !== userId)) return false;
  const result = await getPool().query("DELETE FROM tests WHERE id = $1", [testId]);
  return (result.rowCount ?? 0) > 0;
}

export async function resetPortalDatabase(): Promise<void> {
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(6705070)");
    await client.query(
      `TRUNCATE TABLE
        attempts, mistakes, tests, ai_usage, analytics_sessions,
        password_reset_tokens, feedbacks, users`
    );
    await seedDatabase(client);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
