import React, { useState } from "react";
import { SUBJECT_META, SUBJECT_ORDER, formatMarks } from "../../shared/scoring";
import type { SubjectCode, TestAttempt } from "../../shared/types";

interface Props {
  attempts: TestAttempt[];
  onSelectAttempt: (attempt: TestAttempt) => void;
}

export const ScoreTrendChart: React.FC<Props> = ({ attempts, onSelectAttempt }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const fullAttempts = attempts
    .filter((a) => a.kind === "full")
    .sort((a, b) => new Date(a.submittedAt).getTime() - new Date(b.submittedAt).getTime());

  // Aggregate subject performance across full mocks
  const subjAgg = new Map<
    SubjectCode,
    { obtained: number; max: number; correct: number; wrong: number; total: number }
  >();
  for (const a of fullAttempts) {
    for (const sb of a.summary.subjectBreakdown) {
      const cur = subjAgg.get(sb.subject) ?? {
        obtained: 0,
        max: 0,
        correct: 0,
        wrong: 0,
        total: 0,
      };
      cur.obtained += sb.obtainedMarks;
      cur.max += sb.maxMarks;
      cur.correct += sb.correct;
      cur.wrong += sb.wrong;
      cur.total += sb.totalQuestions;
      subjAgg.set(sb.subject, cur);
    }
  }

  const width = 680;
  const height = 220;
  const padL = 42;
  const padR = 20;
  const padT = 20;
  const padB = 34;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const maxY = 80;

  const points = fullAttempts.map((a, idx) => {
    const x =
      fullAttempts.length <= 1
        ? padL + plotW / 2
        : padL + (idx / (fullAttempts.length - 1)) * plotW;
    const clampedScore = Math.max(0, Math.min(maxY, a.summary.obtainedMarks));
    const y = padT + plotH - (clampedScore / maxY) * plotH;
    return { x, y, attempt: a, idx };
  });

  const polyline = points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const bandTop = padT + plotH - (60 / maxY) * plotH;
  const bandBot = padT + plotH - (40 / maxY) * plotH;

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left: Mock Score Trajectory */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-7">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Full-Length Mock Score Trajectory
            </h3>
            <p className="text-xs text-slate-500">
              {fullAttempts.length} full mocks · Shaded band shows 40–60 mark zone · Click any point to review
            </p>
          </div>
          <div className="flex items-center gap-3 text-[11px] font-medium text-slate-600">
            <span className="flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-indigo-600" /> Completed
            </span>
            <span className="flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> New Attempt
            </span>
          </div>
        </div>

        <div className="relative overflow-x-auto">
          <svg viewBox={`0 0 ${width} ${height}`} className="w-full min-w-[460px]">
            {/* 40-60 band */}
            <rect
              x={padL}
              y={bandTop}
              width={plotW}
              height={bandBot - bandTop}
              fill="#eef2ff"
              opacity={0.9}
            />
            <text
              x={padL + 6}
              y={bandTop + 12}
              fontSize="10"
              fill="#4f46e5"
              fontWeight="600"
            >
              40–60 Score Band
            </text>

            {/* Horizontal grid lines */}
            {[0, 20, 40, 60, 80].map((val) => {
              const y = padT + plotH - (val / maxY) * plotH;
              return (
                <g key={val}>
                  <line
                    x1={padL}
                    y1={y}
                    x2={padL + plotW}
                    y2={y}
                    stroke="#e2e8f0"
                    strokeDasharray="3 3"
                  />
                  <text
                    x={padL - 8}
                    y={y + 3}
                    textAnchor="end"
                    fontSize="10"
                    fill="#64748b"
                  >
                    {val}
                  </text>
                </g>
              );
            })}

            {/* Line */}
            {points.length > 1 && (
              <polyline
                fill="none"
                stroke="#4f46e5"
                strokeWidth="2.5"
                strokeLinejoin="round"
                points={polyline}
              />
            )}

            {/* Data points */}
            {points.map((p) => {
              const isNew = p.attempt.origin === "user";
              const isPeak = p.attempt.summary.obtainedMarks >= 52;
              const isDip = p.attempt.summary.obtainedMarks <= 35;
              const fill = isNew
                ? "#10b981"
                : isPeak
                  ? "#0ea5e9"
                  : isDip
                    ? "#f59e0b"
                    : "#4f46e5";
              const isHovered = hoveredIdx === p.idx;
              return (
                <g
                  key={p.attempt.id}
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredIdx(p.idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  onClick={() => onSelectAttempt(p.attempt)}
                >
                  <circle
                    cx={p.x}
                    cy={p.y}
                    r={isHovered ? 7 : 5}
                    fill={fill}
                    stroke="#ffffff"
                    strokeWidth="2"
                  />
                  <text
                    x={p.x}
                    y={height - 10}
                    textAnchor="middle"
                    fontSize="10"
                    fill="#64748b"
                  >
                    M{p.idx + 1}
                  </text>
                  {(isHovered || isPeak || isDip || isNew) && (
                    <text
                      x={p.x}
                      y={p.y - 10}
                      textAnchor="middle"
                      fontSize="10"
                      fontWeight="700"
                      fill="#0f172a"
                    >
                      {formatMarks(p.attempt.summary.obtainedMarks)}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </div>

        {hoveredIdx !== null && points[hoveredIdx] && (
          <div className="mt-2 flex flex-wrap items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-700">
            <span className="font-semibold">{points[hoveredIdx].attempt.testTitle}</span>
            <span>
              Score:{" "}
              <strong className="text-indigo-700">
                {formatMarks(points[hoveredIdx].attempt.summary.obtainedMarks)} /{" "}
                {points[hoveredIdx].attempt.summary.totalMarks}
              </strong>{" "}
              · GA:{" "}
              <strong>
                {formatMarks(points[hoveredIdx].attempt.summary.aptitudeMarks)} / 15
              </strong>{" "}
              · Accuracy:{" "}
              <strong>{points[hoveredIdx].attempt.summary.accuracy}%</strong>
            </span>
          </div>
        )}
      </div>

      {/* Right: Subject Mastery Breakdown */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-5">
        <div className="mb-3">
          <h3 className="text-sm font-bold text-slate-900">
            Subject-Wise Score % Across Full Mocks
          </h3>
          <p className="text-xs text-slate-500">
            Target your 0/negative gap subjects (EM, CN, COA, DMS) to jump +25 marks
          </p>
        </div>

        <div className="space-y-2.5">
          {SUBJECT_ORDER.map((code) => {
            const agg = subjAgg.get(code);
            if (!agg || agg.max === 0) return null;
            const pct = Math.max(0, Math.round((agg.obtained / agg.max) * 100));
            const rawPct = Math.round((agg.obtained / agg.max) * 100);
            const meta = SUBJECT_META[code];
            const barColor =
              meta.group === "weak_target"
                ? "bg-rose-500"
                : meta.group === "aptitude"
                  ? "bg-indigo-600"
                  : "bg-emerald-500";
            return (
              <div key={code} className="text-xs">
                <div className="mb-1 flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <span className="font-semibold text-slate-800">{meta.short}</span>
                    {meta.group === "weak_target" && (
                      <span className="rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700">
                        Gap Subject
                      </span>
                    )}
                  </div>
                  <span className="font-mono text-[11px] text-slate-600">
                    {formatMarks(agg.obtained)} / {agg.max} ({rawPct}%)
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full rounded-full transition-all ${barColor}`}
                    style={{ width: `${Math.min(100, Math.max(pct, rawPct < 0 ? 4 : pct))}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
