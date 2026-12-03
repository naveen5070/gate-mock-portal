import React, { useEffect, useState } from "react";
import { Medal, Trophy, X } from "lucide-react";
import { formatMarks } from "../../shared/scoring";
import type { LeaderboardEntry } from "../../shared/types";
import { fetchLeaderboardApi } from "../lib/api";

interface Props {
  testId: string;
  testTitle: string;
  currentUserId?: string;
  onClose: () => void;
}

export const LeaderboardModal: React.FC<Props> = ({
  testId,
  testTitle,
  currentUserId,
  onClose,
}) => {
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchLeaderboardApi(testId)
      .then((res) => setEntries(res.entries))
      .finally(() => setLoading(false));
  }, [testId]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
      <div className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="rounded-lg bg-amber-100 p-2 text-amber-700">
              <Trophy className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900">
                Mock Test Leaderboard
              </h3>
              <p className="text-xs text-slate-500">
                {testTitle} · {entries.length} attempted users ranked
              </p>
            </div>
          </div>
          <button onClick={onClose} className="rounded p-1 text-slate-400 hover:bg-slate-100">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="overflow-y-auto p-6">
          {loading ? (
            <div className="py-8 text-center text-xs text-slate-500">Loading rankings...</div>
          ) : entries.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500">
              No attempts recorded on this test yet. Be the first to take #1!
            </div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-3 py-2.5">Rank</th>
                  <th className="px-3 py-2.5">Candidate</th>
                  <th className="px-3 py-2.5">Score</th>
                  <th className="px-3 py-2.5">Accuracy</th>
                  <th className="px-3 py-2.5 text-right">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {entries.map((e) => {
                  const isMe = e.userId === currentUserId;
                  return (
                    <tr
                      key={e.userId}
                      className={isMe ? "bg-indigo-50/80 font-semibold" : "hover:bg-slate-50"}
                    >
                      <td className="px-3 py-2.5">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-extrabold ${
                            e.rank === 1
                              ? "bg-amber-100 text-amber-800"
                              : e.rank === 2
                                ? "bg-slate-200 text-slate-800"
                                : e.rank === 3
                                  ? "bg-orange-100 text-orange-800"
                                  : "text-slate-600"
                          }`}
                        >
                          {e.rank <= 3 && <Medal className="h-3 w-3" />}#{e.rank}
                        </span>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="text-slate-900">
                          {e.displayName}{" "}
                          {isMe && (
                            <span className="ml-1 rounded bg-indigo-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                              YOU
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-slate-400">@{e.username}</div>
                      </td>
                      <td className="px-3 py-2.5 font-mono font-bold text-indigo-700">
                        {formatMarks(e.score)} / {e.totalMarks}
                      </td>
                      <td className="px-3 py-2.5">{e.accuracy}%</td>
                      <td className="px-3 py-2.5 text-right font-mono text-slate-500">
                        {Math.round(e.timeSpentSeconds / 60)}m
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
};
