import React, { useEffect, useState } from "react";
import { CheckCircle2, KeyRound, X } from "lucide-react";
import { confirmResetPasswordApi, verifyResetTokenApi } from "../lib/api";

interface Props {
  token: string;
  onClose: () => void;
  onResetComplete: (message: string) => void;
}

export const ResetPasswordModal: React.FC<Props> = ({
  token,
  onClose,
  onResetComplete,
}) => {
  const [checking, setChecking] = useState(true);
  const [valid, setValid] = useState(false);
  const [username, setUsername] = useState<string | undefined>();
  const [newPassword, setNewPassword] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [doneMsg, setDoneMsg] = useState<string | null>(null);

  useEffect(() => {
    verifyResetTokenApi(token)
      .then((res) => {
        setValid(res.valid);
        setUsername(res.username);
      })
      .finally(() => setChecking(false));
  }, [token]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (newPassword.length < 4) {
      setError("Password must be at least 4 characters.");
      return;
    }
    if (newPassword !== confirmPw) {
      setError("Passwords do not match.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await confirmResetPasswordApi({ token, newPassword });
      setDoneMsg(res.message);
      setTimeout(() => {
        onResetComplete("Password updated! Please sign in with your new password.");
      }, 1400);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update password");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="rounded-lg bg-indigo-100 p-2 text-indigo-700">
              <KeyRound className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900">Set New Password</h3>
              <p className="text-xs text-slate-500">
                {username ? `Resetting password for @${username}` : "Password reset verification"}
              </p>
            </div>
          </div>
          <button onClick={onClose} className="rounded p-1 text-slate-400 hover:bg-slate-100">
            <X className="h-4 w-4" />
          </button>
        </div>

        {checking ? (
          <div className="py-6 text-center text-xs text-slate-500">
            Verifying reset link...
          </div>
        ) : !valid ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-800">
              This password reset link is invalid, expired, or has already been used. Request a fresh link from Sign In → Forgot password.
            </div>
            <button
              onClick={onClose}
              className="w-full rounded-xl bg-slate-900 py-2.5 text-xs font-bold text-white"
            >
              Close
            </button>
          </div>
        ) : doneMsg ? (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs font-semibold text-emerald-800">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
            <span>{doneMsg}</span>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">New Password</label>
              <input
                type="password"
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="At least 4 characters"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                Confirm New Password
              </label>
              <input
                type="password"
                required
                value={confirmPw}
                onChange={(e) => setConfirmPw(e.target.value)}
                placeholder="Re-enter new password"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none"
              />
            </div>

            {error && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-700">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-indigo-600 py-2.5 text-xs font-bold text-white shadow hover:bg-indigo-700 disabled:opacity-60"
            >
              {submitting ? "Updating Password..." : "Update Password & Sign In"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
