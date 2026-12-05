import React, { useEffect, useState } from "react";
import { ArrowLeft, ExternalLink, Eye, EyeOff, Lock, LogIn, Mail, UserPlus, X } from "lucide-react";
import type { AuthUser, PortalDatabase } from "../../shared/types";
import {
  forgotPasswordApi,
  forgotUsernameApi,
  loginApi,
  registerApi,
} from "../lib/api";

interface Props {
  initialMode?: "login" | "register";
  initialNotice?: string | null;
  onClose: () => void;
  onSuccess: (user: AuthUser, db: PortalDatabase) => void;
  onOpenResetToken?: (token: string) => void;
}

export const AuthModal: React.FC<Props> = ({
  initialMode = "login",
  initialNotice = null,
  onClose,
  onSuccess,
  onOpenResetToken,
}) => {
  const [view, setView] = useState<"login" | "register" | "forgot_pw" | "forgot_user">(
    initialMode
  );
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(initialNotice);
  const [localResetUrl, setLocalResetUrl] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const switchView = (next: typeof view) => {
    setView(next);
    setPassword("");
    setShowPassword(false);
    setError(null);
    setInfoMsg(null);
    setLocalResetUrl(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setInfoMsg(null);
    setLocalResetUrl(null);

    try {
      if (view === "login") {
        const res = await loginApi({ username, password });
        onSuccess(res.user, res.db);
      } else if (view === "register") {
        const res = await registerApi({
          username,
          displayName,
          password,
          recoveryEmail: email,
        });
        onSuccess(res.user, res.db);
      } else if (view === "forgot_pw") {
        const res = await forgotPasswordApi({ email });
        setInfoMsg(res.message);
        if (res.localResetUrl) {
          setLocalResetUrl(res.localResetUrl);
        }
      } else {
        const res = await forgotUsernameApi({ email });
        setInfoMsg(res.message);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed");
    } finally {
      setLoading(false);
    }
  };

  const extractTokenFromUrl = (urlStr: string) => {
    try {
      const u = new URL(urlStr);
      return u.searchParams.get("resetToken");
    } catch {
      return null;
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Account sign in or registration"
    >
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="rounded-lg bg-indigo-100 p-2 text-indigo-700">
              <Lock className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900">
                {view === "login"
                  ? "Sign In"
                  : view === "register"
                    ? "Create Account"
                    : view === "forgot_pw"
                      ? "Password Assistance"
                      : "Find Your Username"}
              </h3>
              <p className="text-xs text-slate-500">
                {view === "forgot_pw"
                  ? "Enter your email to receive a password reset link"
                  : view === "forgot_user"
                    ? "Enter your email to recover your username"
                    : "Save mock attempts, ranks & personalized cheat sheets"}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close authentication modal"
            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {(view === "login" || view === "register") && (
          <div className="mb-4 grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1 text-xs font-bold">
            <button
              type="button"
              onClick={() => switchView("login")}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 transition ${
                view === "login" ? "bg-white text-indigo-700 shadow-sm" : "text-slate-600"
              }`}
            >
              <LogIn className="h-3.5 w-3.5" /> Sign In
            </button>
            <button
              type="button"
              onClick={() => switchView("register")}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 transition ${
                view === "register" ? "bg-white text-indigo-700 shadow-sm" : "text-slate-600"
              }`}
            >
              <UserPlus className="h-3.5 w-3.5" /> Create Account
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          {(view === "login" || view === "register") && (
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Username</label>
              <input
                type="text"
                required
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Enter username (e.g., student_01)"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none"
              />
            </div>
          )}

          {view === "register" && (
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Display Name</label>
              <input
                type="text"
                autoComplete="name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Your name on leaderboard"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none"
              />
            </div>
          )}

          {(view === "register" || view === "forgot_pw" || view === "forgot_user") && (
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Email Address</label>
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none"
              />
            </div>
          )}

          {(view === "login" || view === "register") && (
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Password</label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  autoComplete={view === "login" ? "current-password" : "new-password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  className="w-full rounded-lg border border-slate-300 py-2 pl-3 pr-9 text-xs focus:border-indigo-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                >
                  {showPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                </button>
              </div>
              {/* Forgot Password & Forgot Username placed cleanly BELOW Password */}
              {view === "login" && (
                <div className="mt-2 flex items-center justify-between text-[11px]">
                  <button
                    type="button"
                    onClick={() => switchView("forgot_pw")}
                    className="font-semibold text-indigo-600 hover:underline"
                  >
                    Forgot password?
                  </button>
                  <button
                    type="button"
                    onClick={() => switchView("forgot_user")}
                    className="font-semibold text-slate-500 hover:text-indigo-600 hover:underline"
                  >
                    Forgot username?
                  </button>
                </div>
              )}
            </div>
          )}

          {infoMsg && (
            <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
              <div className="flex items-start gap-2">
                <Mail className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <span>{infoMsg}</span>
              </div>
              {localResetUrl && (
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      const tok = extractTokenFromUrl(localResetUrl);
                      if (tok && onOpenResetToken) {
                        onOpenResetToken(tok);
                      } else {
                        window.location.href = localResetUrl;
                      }
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-indigo-700"
                  >
                    Open Password Reset Link <ExternalLink className="h-3 w-3" />
                  </button>
                </div>
              )}
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-indigo-600 py-2.5 text-xs font-bold text-white shadow hover:bg-indigo-700 disabled:opacity-60"
          >
            {loading
              ? "Please wait..."
              : view === "login"
                ? "Sign In"
                : view === "register"
                  ? "Create Account & Start"
                  : view === "forgot_pw"
                    ? "Send Password Reset Link"
                    : "Recover Username"}
          </button>

          {(view === "forgot_pw" || view === "forgot_user") && (
            <button
              type="button"
              onClick={() => switchView("login")}
              className="flex w-full items-center justify-center gap-1 pt-1 text-xs font-semibold text-slate-600 hover:text-indigo-700"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back to Sign In
            </button>
          )}
        </form>
      </div>
    </div>
  );
};
