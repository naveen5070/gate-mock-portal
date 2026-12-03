import React, { useState } from "react";
import { Flame, Rocket } from "lucide-react";
import { formatMarks } from "../../shared/scoring";

interface Props {
  avgTotal: number;
  avgGa: number;
  avgWeak: number;
  onStartGapDrill: (subj: "EM" | "CN" | "COA" | "DMS") => void;
}

export const ScoreSimulator: React.FC<Props> = ({
  avgTotal,
  avgGa,
  avgWeak,
  onStartGapDrill,
}) => {
  const [gapTargetPct, setGapTargetPct] = useState(55);
  const [extraStrongMarks, setExtraStrongMarks] = useState(3);

  const avgStrong = avgTotal - avgGa - avgWeak;
  const projectedGapMarks = (31 * gapTargetPct) / 100;
  const projectedTotal = Math.min(100, avgGa + avgStrong + extraStrongMarks + projectedGapMarks);
  const gain = projectedTotal - avgTotal;

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="rounded-lg bg-emerald-100 p-2 text-emerald-700">
            <Rocket className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">
              Target 65+ Score Simulator (Based on Your Real Averages)
            </h3>
            <p className="text-xs text-slate-500">
              See how fixing EM, CN, COA & DMS converts your current {formatMarks(avgTotal)} avg into a top GATE CS score
            </p>
          </div>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-right">
          <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
            Projected Score
          </div>
          <div className="text-xl font-extrabold text-emerald-800">
            {formatMarks(projectedTotal)}{" "}
            <span className="text-xs font-bold text-emerald-600">
              (+{formatMarks(gain)})
            </span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="rounded-xl bg-slate-50 p-3.5">
          <div className="mb-1.5 flex justify-between text-xs font-semibold">
            <span className="text-slate-700">
              EM + CN + COA + DMS Target ({gapTargetPct}% of 31 marks)
            </span>
            <span className="font-mono font-bold text-indigo-700">
              {formatMarks(projectedGapMarks)} / 31
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={85}
            step={5}
            value={gapTargetPct}
            onChange={(e) => setGapTargetPct(Number(e.target.value))}
            className="w-full accent-indigo-600"
          />
          <div className="mt-1 flex justify-between text-[10px] text-slate-400">
            <span>Current: {formatMarks(avgWeak)}</span>
            <span>50% (+15.5)</span>
            <span>80% (+24.8)</span>
          </div>
        </div>

        <div className="rounded-xl bg-slate-50 p-3.5">
          <div className="mb-1.5 flex justify-between text-xs font-semibold">
            <span className="text-slate-700">
              Extra Polish in Strong-6 & Aptitude
            </span>
            <span className="font-mono font-bold text-emerald-700">
              +{extraStrongMarks} marks
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={10}
            step={1}
            value={extraStrongMarks}
            onChange={(e) => setExtraStrongMarks(Number(e.target.value))}
            className="w-full accent-emerald-600"
          />
          <div className="mt-1 flex justify-between text-[10px] text-slate-400">
            <span>Current Strong+GA: {formatMarks(avgGa + avgStrong)}</span>
            <span>+10 marks</span>
          </div>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
        <span className="flex items-center gap-1 text-xs font-bold text-slate-700">
          <Flame className="h-3.5 w-3.5 text-amber-600" /> Quick-Start Subject Drills:
        </span>
        {(["EM", "CN", "COA", "DMS"] as const).map((code) => (
          <button
            key={code}
            onClick={() => onStartGapDrill(code)}
            className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-800 hover:bg-rose-100"
          >
            {code} Topic Test →
          </button>
        ))}
      </div>
    </div>
  );
};
