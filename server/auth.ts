import crypto from "node:crypto";
import type { Request, Response, NextFunction } from "express";

let developmentSessionSecret: string | null = null;

function getSessionSecret(): string {
  const configuredSecret = process.env.SESSION_SECRET?.trim();
  if (process.env.NODE_ENV === "production") {
    if (!configuredSecret) {
      throw new Error("SESSION_SECRET is required in production.");
    }
    if (configuredSecret.length < 32) {
      throw new Error("SESSION_SECRET must be at least 32 characters in production.");
    }
    return configuredSecret;
  }

  if (configuredSecret) return configuredSecret;
  if (!developmentSessionSecret) {
    developmentSessionSecret = crypto.randomBytes(32).toString("hex");
  }
  return developmentSessionSecret;
}

export function validateSessionSecret(): void {
  getSessionSecret();
}

export const SESSION_COOKIE = "gate_portal_session";

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const candidate = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, "hex");
  if (candidate.length !== expected.length) return false;
  return crypto.timingSafeEqual(candidate, expected);
}

export function signSessionToken(payload: { userId: string; role: string; exp: number }): string {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = crypto.createHmac("sha256", getSessionSecret()).update(body).digest("base64url");
  return `${body}.${sig}`;
}

export function verifySessionToken(
  token: string | undefined
): { userId: string; role: string; exp: number } | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expectedSig = crypto.createHmac("sha256", getSessionSecret()).update(body).digest("base64url");
  if (sig.length !== expectedSig.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expectedSig))) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf-8")) as {
      userId: string;
      role: string;
      exp: number;
    };
    if (!parsed.userId || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function parseCookies(req: Request): Record<string, string> {
  const header = req.headers.cookie;
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    out[k] = decodeURIComponent(v);
  }
  return out;
}

export function setSessionCookie(res: Response, userId: string, role: string): void {
  const token = signSessionToken({
    userId,
    role,
    exp: Date.now() + 30 * 24 * 60 * 60 * 1000, // 30 days
  });
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 30 * 24 * 60 * 60 * 1000,
    path: "/",
  });
}

export function clearSessionCookie(res: Response): void {
  res.clearCookie(SESSION_COOKIE, {
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
  });
}

export function getAuthFromRequest(req: Request): { userId: string; role: string } | null {
  const cookies = parseCookies(req);
  const parsed = verifySessionToken(cookies[SESSION_COOKIE]);
  if (!parsed) return null;
  return { userId: parsed.userId, role: parsed.role };
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const auth = getAuthFromRequest(req);
  if (!auth) {
    res.status(401).json({ error: "Please sign in to perform this action." });
    return;
  }
  (req as Request & { auth: { userId: string; role: string } }).auth = auth;
  next();
}

export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const auth = getAuthFromRequest(req);
  if (!auth || auth.role !== "admin") {
    res.status(403).json({ error: "Admin access required." });
    return;
  }
  (req as Request & { auth: { userId: string; role: string } }).auth = auth;
  next();
}
