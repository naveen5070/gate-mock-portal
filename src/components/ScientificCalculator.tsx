import React, { useState } from "react";
import { Calculator, X } from "lucide-react";

interface Props {
  onClose: () => void;
}

export const ScientificCalculator: React.FC<Props> = ({ onClose }) => {
  const [expr, setExpr] = useState("");
  const [result, setResult] = useState("0");
  const [degMode, setDegMode] = useState(true);
  const [memory, setMemory] = useState(0);

  const append = (val: string) => {
    setExpr((prev) => prev + val);
  };

  const evaluate = () => {
    try {
      const toRad = (x: number) => (degMode ? (x * Math.PI) / 180 : x);
      const factorial = (n: number): number => {
        if (n < 0 || !Number.isInteger(n) || n > 170) return NaN;
        let r = 1;
        for (let i = 2; i <= n; i++) r *= i;
        return r;
      };
      const sanitized = expr
        .replace(/π/g, "Math.PI")
        .replace(/\be\b/g, "Math.E")
        .replace(/sin\(/g, "SIN(")
        .replace(/cos\(/g, "COS(")
        .replace(/tan\(/g, "TAN(")
        .replace(/ln\(/g, "Math.log(")
        .replace(/log\(/g, "Math.log10(")
        .replace(/sqrt\(/g, "Math.sqrt(")
        .replace(/abs\(/g, "Math.abs(")
        .replace(/\^/g, "**");

      const fn = new Function(
        "SIN",
        "COS",
        "TAN",
        "fact",
        `return (${sanitized});`
      );
      const val = fn(
        (x: number) => Math.sin(toRad(x)),
        (x: number) => Math.cos(toRad(x)),
        (x: number) => Math.tan(toRad(x)),
        factorial
      );
      if (typeof val === "number" && Number.isFinite(val)) {
        const rounded = Math.abs(val) < 1e-12 ? 0 : +val.toPrecision(10);
        setResult(String(rounded));
      } else {
        setResult("Error");
      }
    } catch {
      setResult("Error");
    }
  };

  const applyUnary = (fn: (x: number) => number, label?: string) => {
    const cur = Number(expr || result);
    if (!Number.isFinite(cur)) {
      setResult("Error");
      return;
    }
    const out = fn(cur);
    if (Number.isFinite(out)) {
      const rounded = +out.toPrecision(10);
      setResult(String(rounded));
      setExpr(String(rounded));
    } else {
      setResult("Error");
    }
    void label;
  };

  const btns: { label: string; action: () => void; cls?: string }[] = [
    { label: "sin", action: () => append("sin(") },
    { label: "cos", action: () => append("cos(") },
    { label: "tan", action: () => append("tan(") },
    { label: "ln", action: () => append("ln(") },
    { label: "log", action: () => append("log(") },

    { label: "x²", action: () => applyUnary((x) => x * x) },
    { label: "√", action: () => append("sqrt(") },
    { label: "x^y", action: () => append("^") },
    { label: "(", action: () => append("(") },
    { label: ")", action: () => append(")") },

    { label: "7", action: () => append("7"), cls: "bg-white font-semibold" },
    { label: "8", action: () => append("8"), cls: "bg-white font-semibold" },
    { label: "9", action: () => append("9"), cls: "bg-white font-semibold" },
    { label: "DEL", action: () => setExpr((p) => p.slice(0, -1)), cls: "bg-amber-50 text-amber-800" },
    {
      label: "AC",
      action: () => {
        setExpr("");
        setResult("0");
      },
      cls: "bg-rose-50 text-rose-700 font-semibold",
    },

    { label: "4", action: () => append("4"), cls: "bg-white font-semibold" },
    { label: "5", action: () => append("5"), cls: "bg-white font-semibold" },
    { label: "6", action: () => append("6"), cls: "bg-white font-semibold" },
    { label: "×", action: () => append("*") },
    { label: "÷", action: () => append("/") },

    { label: "1", action: () => append("1"), cls: "bg-white font-semibold" },
    { label: "2", action: () => append("2"), cls: "bg-white font-semibold" },
    { label: "3", action: () => append("3"), cls: "bg-white font-semibold" },
    { label: "+", action: () => append("+") },
    { label: "-", action: () => append("-") },

    { label: "0", action: () => append("0"), cls: "bg-white font-semibold" },
    { label: ".", action: () => append("."), cls: "bg-white font-semibold" },
    { label: "π", action: () => append("π") },
    { label: "e", action: () => append("e") },
    {
      label: "=",
      action: evaluate,
      cls: "bg-indigo-600 text-white hover:bg-indigo-700 font-bold",
    },
  ];

  return (
    <div className="fixed bottom-4 right-4 z-50 w-80 rounded-xl border border-slate-300 bg-slate-100 shadow-2xl">
      <div className="flex items-center justify-between rounded-t-xl bg-slate-800 px-3 py-2 text-white">
        <div className="flex items-center gap-2 text-xs font-semibold">
          <Calculator className="h-4 w-4 text-indigo-300" />
          GATE Scientific Calculator
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setDegMode((d) => !d)}
            className="rounded bg-slate-700 px-2 py-0.5 text-[11px] font-medium hover:bg-slate-600"
          >
            {degMode ? "DEG" : "RAD"}
          </button>
          <button onClick={onClose} className="rounded p-0.5 hover:bg-slate-700">
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="p-3">
        <div className="mb-2 rounded-lg border border-slate-300 bg-white p-2 text-right font-mono">
          <div className="min-h-[18px] truncate text-xs text-slate-500">{expr || " "}</div>
          <div className="truncate text-lg font-bold text-slate-900">{result}</div>
        </div>

        <div className="mb-2 flex items-center justify-between gap-1 text-[11px]">
          <button
            onClick={() => setMemory(0)}
            className="flex-1 rounded border border-slate-300 bg-slate-200 py-1 hover:bg-slate-300"
          >
            MC
          </button>
          <button
            onClick={() => setExpr((p) => p + String(memory))}
            className="flex-1 rounded border border-slate-300 bg-slate-200 py-1 hover:bg-slate-300"
          >
            MR ({memory})
          </button>
          <button
            onClick={() => setMemory((m) => m + (Number(result) || 0))}
            className="flex-1 rounded border border-slate-300 bg-slate-200 py-1 hover:bg-slate-300"
          >
            M+
          </button>
          <button
            onClick={() =>
              applyUnary((x) => {
                if (x < 0 || !Number.isInteger(x) || x > 20) return NaN;
                let r = 1;
                for (let i = 2; i <= x; i++) r *= i;
                return r;
              })
            }
            className="flex-1 rounded border border-slate-300 bg-slate-200 py-1 hover:bg-slate-300"
          >
            n!
          </button>
          <button
            onClick={() => applyUnary((x) => 1 / x)}
            className="flex-1 rounded border border-slate-300 bg-slate-200 py-1 hover:bg-slate-300"
          >
            1/x
          </button>
        </div>

        <div className="grid grid-cols-5 gap-1.5">
          {btns.map((b) => (
            <button
              key={b.label}
              onClick={b.action}
              className={`rounded-md border border-slate-300 py-2 text-xs shadow-sm transition hover:brightness-95 ${
                b.cls || "bg-slate-50 text-slate-800"
              }`}
            >
              {b.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
