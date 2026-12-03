import React, { useEffect, useState } from "react";
import {
  Activity,
  Clock,
  Download,
  KeyRound,
  Mail,
  ShieldAlert,
  TrendingUp,
  Users,
} from "lucide-react";
import type { AdminAnalytics, AuthUser } from "../../shared/types";
import {
  adminResetUserPasswordApi,
  changePasswordApi,
  fetchAdminAnalyticsApi,
} from "../lib/api";

interface Props {
  user: AuthUser;
  onPasswordChanged: (u: AuthUser) => void;
}

export const AdminDashboard: React.FC<Props> = ({ user, onPasswordChanged }) => {
  const [data, setData] = useState<AdminAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [curPw, setCurPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [pwMsg, setPwMsg] = useState<string | null>(null);

  const [resetUsername, setResetUsername] = useState("");
  const [resetPw, setResetPw] = useState("");
  const [resetMsg, setResetMsg] = useState<string | null>(null);

  useEffect(() => {
    fetchAdminAnalyticsApi()
      .then(setData)
      .catch((e) => setError(e instanceof Error ? e.message : "Failed to load analytics"))
      .finally(() => setLoading(false));
  }, []);

  const handleChangePw = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwMsg(null);
    try {
      const res = await changePasswordApi({ currentPassword: curPw, newPassword: newPw });
      onPasswordChanged(res.user);
      setCurPw("");
      setNewPw("");
      setPwMsg("Admin password updated successfully.");
    } catch (err) {
      setPwMsg(err instanceof Error ? err.message : "Failed to update password");
    }
  };

  const handleResetStudentPw = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetMsg(null);
    try {
      await adminResetUserPasswordApi({ username: resetUsername, newPassword: resetPw });
      setResetMsg(`Password reset for @${resetUsername}.`);
      setResetUsername("");
      setResetPw("");
    } catch (err) {
      setResetMsg(err instanceof Error ? err.message : "Reset failed");
    }
  };

  const handleExportCsv = () => {
    if (!data) return;
    const rows = [
      ["Metric", "Value"],
      ["Registered Users", String(data.totalUsers)],
      ["Unique Visitors", String(data.totalUniqueVisitors)],
      ["DAU (Daily Active Users)", String(data.dau)],
      ["WAU (Weekly Active Users)", String(data.wau)],
      ["MAU (Monthly Active Users)", String(data.mau)],
      ["Avg Time Spent Per Session (mins)", String(data.avgSessionMinutes)],
      ["Total Study Hours Logged", String(data.totalStudyHours)],
      ["Total Mock Attempts", String(data.totalAttempts)],
      [],
      ["Date", "Unique Visitors", "Mock Attempts", "Avg Session Minutes"],
      ...data.dailyTraffic.map((d) => [d.date, String(d.visitors), String(d.attempts), String(d.avgMinutes)]),
    ];
    const csv = rows.map((r) => r.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `gate-portal-brand-analytics-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return <div className="p-8 text-center text-xs text-slate-500">Loading admin analytics...</div>;
  }

  if (error || !data) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-xs text-rose-700">
        {error || "Analytics unavailable"}
      </div>
    );
  }

  const maxVisitors = Math.max(1, ...data.dailyTraffic.map((d) => d.visitors));

  return (
    <div className="space-y-6">
      {user.mustChangePassword && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 text-amber-600" />
            <span>
              <strong>Security Notice:</strong> You are using the default <code>admin</code> password. Change it below before deploying online.
            </span>
          </div>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold text-slate-900">
            Admin Traffic & Brand Sponsorship Analytics
          </h2>
          <p className="text-xs text-slate-500">
            Live platform reach, retention, and study-time metrics ready for sponsor pitches
          </p>
        </div>
        <button
          onClick={handleExportCsv}
          className="flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-600"
        >
          <Download className="h-3.5 w-3.5" /> Export Brand Pitch CSV
        </button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            Unique Visitors
            <Users className="h-4 w-4 text-indigo-500" />
          </div>
          <div className="mt-1.5 text-2xl font-extrabold text-slate-900">
            {data.totalUniqueVisitors}
          </div>
          <div className="text-[11px] text-slate-500">{data.totalUsers} registered users</div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            DAU / WAU / MAU
            <Activity className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="mt-1.5 text-xl font-extrabold text-emerald-700">
            {data.dau} / {data.wau} / {data.mau}
          </div>
          <div className="text-[11px] text-slate-500">Daily · Weekly · Monthly</div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            Avg Time / Session
            <Clock className="h-4 w-4 text-sky-500" />
          </div>
          <div className="mt-1.5 text-2xl font-extrabold text-sky-700">
            {data.avgSessionMinutes} <span className="text-xs font-medium">mins</span>
          </div>
          <div className="text-[11px] text-slate-500">High-attention EdTech dwell</div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            Total Study Hours
            <TrendingUp className="h-4 w-4 text-amber-500" />
          </div>
          <div className="mt-1.5 text-2xl font-extrabold text-slate-900">
            {data.totalStudyHours} <span className="text-xs font-medium">hrs</span>
          </div>
          <div className="text-[11px] text-slate-500">Cumulative user focus</div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            Tests Submitted
            <Activity className="h-4 w-4 text-violet-500" />
          </div>
          <div className="mt-1.5 text-2xl font-extrabold text-slate-900">
            {data.totalAttempts}
          </div>
          <div className="text-[11px] text-slate-500">
            Full: {data.fullAttempts} · Subj: {data.subjectAttempts}
          </div>
        </div>
      </div>

      {/* 14-Day Traffic Bar Chart + Popular Tests */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-7">
          <h3 className="mb-1 text-sm font-bold text-slate-900">
            14-Day Visitor & Engagement Trend
          </h3>
          <p className="mb-4 text-xs text-slate-500">
            Daily unique visitors with average session duration (mins)
          </p>
          <div className="flex h-44 items-end gap-2">
            {data.dailyTraffic.map((d) => {
              const hPct = Math.max(8, Math.round((d.visitors / maxVisitors) * 100));
              return (
                <div key={d.date} className="flex flex-1 flex-col items-center gap-1">
                  <span className="text-[10px] font-bold text-indigo-700">{d.visitors}</span>
                  <div
                    className="w-full rounded-t-md bg-indigo-500 transition-all hover:bg-indigo-600"
                    style={{ height: `${hPct}%` }}
                    title={`${d.date}: ${d.visitors} visitors, ${d.avgMinutes}m avg, ${d.attempts} attempts`}
                  />
                  <span className="text-[9px] text-slate-400">{d.date.slice(5)}</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-5">
          <h3 className="mb-3 text-sm font-bold text-slate-900">Most Attempted Tests</h3>
          <div className="space-y-2.5 text-xs">
            {data.popularTests.map((t) => (
              <div
                key={t.testId}
                className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2"
              >
                <div className="min-w-0 pr-2">
                  <div className="truncate font-semibold text-slate-900">{t.title}</div>
                  <div className="text-[10px] text-slate-500">Avg score: {t.avgScore}</div>
                </div>
                <span className="shrink-0 rounded-full bg-indigo-100 px-2.5 py-0.5 font-bold text-indigo-700">
                  {t.attempts} runs
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Change Admin Password, Student Password Reset & Recent Users */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-5">
          <form
            onSubmit={handleChangePw}
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
          >
            <div className="mb-3 flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-indigo-600" />
              <h3 className="text-sm font-bold text-slate-900">Change Admin Password</h3>
            </div>
            <div className="space-y-3">
              <input
                type="password"
                required
                value={curPw}
                onChange={(e) => setCurPw(e.target.value)}
                placeholder="Current admin password"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
              <input
                type="password"
                required
                value={newPw}
                onChange={(e) => setNewPw(e.target.value)}
                placeholder="New strong password"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
              <button
                type="submit"
                className="w-full rounded-xl bg-indigo-600 py-2 text-xs font-bold text-white hover:bg-indigo-700"
              >
                Update Admin Password
              </button>
              {pwMsg && <p className="text-xs font-semibold text-indigo-700">{pwMsg}</p>}
            </div>
          </form>

          <form
            onSubmit={handleResetStudentPw}
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
          >
            <div className="mb-3 flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-amber-600" />
              <h3 className="text-sm font-bold text-slate-900">Support: Reset User Password</h3>
            </div>
            <div className="space-y-2.5">
              <input
                type="text"
                required
                value={resetUsername}
                onChange={(e) => setResetUsername(e.target.value)}
                placeholder="Username (e.g. student_01)"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
              <input
                type="password"
                required
                value={resetPw}
                onChange={(e) => setResetPw(e.target.value)}
                placeholder="Temporary new password"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
              <button
                type="submit"
                className="w-full rounded-xl bg-slate-900 py-2 text-xs font-bold text-white hover:bg-indigo-600"
              >
                Reset User Password
              </button>
              {resetMsg && <p className="text-xs font-semibold text-emerald-700">{resetMsg}</p>}
            </div>
          </form>
        </div>

        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm lg:col-span-7">
          <div className="border-b border-slate-200 px-5 py-3">
            <h3 className="text-sm font-bold text-slate-900">Recent User Activity</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-2">User</th>
                  <th className="px-4 py-2">Role</th>
                  <th className="px-4 py-2">Attempts</th>
                  <th className="px-4 py-2 text-right">Last Active</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.recentUsers.map((u) => (
                  <tr key={u.username}>
                    <td className="px-4 py-2 font-semibold text-slate-900">
                      {u.displayName}{" "}
                      <span className="font-normal text-slate-400">@{u.username}</span>
                    </td>
                    <td className="px-4 py-2 capitalize">{u.role}</td>
                    <td className="px-4 py-2 font-mono">{u.attemptsCount}</td>
                    <td className="px-4 py-2 text-right text-slate-500">
                      {new Date(u.lastActiveAt).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Feedback & Brand Collaborations Inbox */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Mail className="h-4 w-4 text-indigo-600" />
            <h3 className="text-sm font-bold text-slate-900">
              Brand Collaborations & User Feedback Inbox ({data.feedbacks.length})
            </h3>
          </div>
        </div>
        {data.feedbacks.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500">
            No footer feedback or brand inquiries submitted yet.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {data.feedbacks.map((fb) => (
              <div key={fb.id} className="p-4 text-xs">
                <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                        fb.category === "brand_collab"
                          ? "bg-amber-100 text-amber-800"
                          : fb.category === "bug"
                            ? "bg-rose-100 text-rose-800"
                            : "bg-indigo-100 text-indigo-800"
                      }`}
                    >
                      {fb.category === "brand_collab" ? "Brand Collab" : fb.category}
                    </span>
                    <strong className="text-slate-900">{fb.name}</strong>
                    <a
                      href={`mailto:${fb.email}`}
                      className="text-indigo-600 hover:underline"
                    >
                      {fb.email}
                    </a>
                  </div>
                  <span className="text-[11px] text-slate-400">
                    {new Date(fb.createdAt).toLocaleString()}
                  </span>
                </div>
                <p className="text-slate-700">{fb.message}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
