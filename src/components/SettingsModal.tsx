import React, { useEffect, useState } from "react";
import { Eye, EyeOff, KeyRound, RotateCcw, X } from "lucide-react";
import type { LlmSettings, PortalDatabase } from "../../shared/types";
import { resetSeedApi, saveLlmSettings } from "../lib/api";

interface Props {
  settings: LlmSettings;
  isAdmin?: boolean;
  onSave: (s: LlmSettings) => void;
  onResetDb: (db: PortalDatabase) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<Props> = ({
  settings,
  isAdmin = false,
  onSave,
  onResetDb,
  onClose,
}) => {
  const [form, setForm] = useState<LlmSettings>(settings);
  const [showKey, setShowKey] = useState(false);
  const [resetting, setResetting] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const handleSave = () => {
    saveLlmSettings(form);
    onSave(form);
    onClose();
  };

  const handleReset = async () => {
    setResetting(true);
    try {
      const res = await resetSeedApi();
      onResetDb(res.db);
      onClose();
    } finally {
      setResetting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="AI and custom API settings"
    >
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-indigo-600" />
            <h3 className="text-base font-extrabold text-slate-900">AI & Custom API Settings</h3>
          </div>
          <button
            onClick={onClose}
            aria-label="Close settings modal"
            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mb-4 text-xs text-slate-600">
          Connect your own AI provider API key below for unlimited custom mock generation and tutor explanations (your key is stored only in your browser).
        </p>

        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">AI Provider</label>
            <select
              value={form.provider}
              onChange={(e) => {
                const provider = e.target.value as LlmSettings["provider"];
                const defaultModel =
                  provider === "gemini"
                    ? "gemini-3.5-flash-lite"
                    : provider === "openai"
                      ? "gpt-4o-mini"
                      : provider === "groq"
                        ? "llama-3.3-70b-versatile"
                        : provider === "openrouter"
                          ? "google/gemini-2.0-flash-001"
                          : "llama3.1";
                setForm({ ...form, provider, model: defaultModel });
              }}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold"
            >
              <option value="gemini">Google Gemini</option>
              <option value="openai">OpenAI</option>
              <option value="groq">Groq</option>
              <option value="openrouter">OpenRouter</option>
              <option value="ollama">Local Ollama</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Model Name</label>
            <input
              type="text"
              value={form.model}
              onChange={(e) => setForm({ ...form, model: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
            />
          </div>

          {form.provider !== "ollama" && (
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                Your API Key (Optional)
              </label>
              <div className="relative">
                <input
                  type={showKey ? "text" : "password"}
                  autoComplete="off"
                  value={form.apiKey}
                  onChange={(e) => setForm({ ...form, apiKey: e.target.value })}
                  placeholder="Paste your API key if needed..."
                  className="w-full rounded-lg border border-slate-300 py-2 pl-3 pr-9 font-mono text-xs"
                />
                <button
                  type="button"
                  onClick={() => setShowKey((v) => !v)}
                  aria-label={showKey ? "Hide API key" : "Show API key"}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                >
                  {showKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                </button>
              </div>
            </div>
          )}

          {form.provider === "ollama" && (
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Ollama Base URL</label>
              <input
                type="text"
                value={form.baseUrl || "http://localhost:11434"}
                onChange={(e) => setForm({ ...form, baseUrl: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
              />
            </div>
          )}
        </div>

        <div className="mt-5 flex items-center justify-between border-t border-slate-200 pt-4">
          {isAdmin ? (
            <button
              onClick={handleReset}
              disabled={resetting}
              className="flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {resetting ? "Resetting..." : "Reset Seed Data"}
            </button>
          ) : (
            <span className="text-[11px] text-slate-400">Stored locally in browser</span>
          )}
          <div className="flex gap-2">
            <button
              onClick={onClose}
              className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700"
            >
              Save Settings
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
