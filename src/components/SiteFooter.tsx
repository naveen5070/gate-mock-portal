import React, { useState } from "react";
import {
  Cpu,
  MessageSquare,
  Send,
  Sparkles,
  Star,
} from "lucide-react";
import { submitFeedbackApi } from "../lib/api";

interface Props {
  onNavigateTab: (tab: "full" | "subjects" | "mistakes" | "formulas") => void;
}

const configuredRepoUrl =
  import.meta.env.VITE_GITHUB_REPO_URL?.trim() ||
  "https://github.com/naveen5070/gate-mock-portal";
const GITHUB_REPO_URL = /^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/?$/.test(
  configuredRepoUrl
)
  ? configuredRepoUrl
  : "";

export const SiteFooter: React.FC<Props> = ({ onNavigateTab }) => {
  const [category, setCategory] = useState<"feedback" | "brand_collab" | "bug">("feedback");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setSent(false);
    try {
      await submitFeedbackApi({ category, name, email, message });
      setSent(true);
      setName("");
      setEmail("");
      setMessage("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send feedback");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <footer id="footer-contact" className="mt-14 border-t border-slate-800 bg-slate-900 text-slate-300">
      <div className="mx-auto grid max-w-7xl grid-cols-1 gap-8 px-4 py-12 sm:px-6 lg:grid-cols-12">
        {/* Column 1: Brand & Mission */}
        <div className="space-y-4 lg:col-span-3">
          <div className="flex items-center gap-2.5 text-white">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600">
              <Cpu className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-extrabold tracking-tight">GATE CS Mock Arena</div>
              <div className="text-[11px] text-slate-400">Exam Prep & Mistake Analytics</div>
            </div>
          </div>
          <p className="text-xs leading-relaxed text-slate-400">
            GATE CS practice tests, generated subject drills, formula guides, and mistake review.
          </p>
          <div className="inline-flex items-center gap-1.5 rounded-full border border-slate-700 bg-slate-800/80 px-3 py-1 text-[11px] font-semibold text-emerald-300">
            <Sparkles className="h-3 w-3" /> 100% Ad-Free Live Exam Mode
          </div>
        </div>

        {/* Column 2: Quick Practice Links */}
        <div className="space-y-3 lg:col-span-2">
          <h4 className="text-xs font-extrabold uppercase tracking-wider text-white">
            Practice Hub
          </h4>
          <ul className="space-y-2 text-xs">
            <li>
              <button
                onClick={() => onNavigateTab("full")}
                className="text-slate-400 hover:text-white"
              >
                65-Q Full-Length Mocks
              </button>
            </li>
            <li>
              <button
                onClick={() => onNavigateTab("subjects")}
                className="text-slate-400 hover:text-white"
              >
                Subject Practice
              </button>
            </li>
            <li>
              <button
                onClick={() => onNavigateTab("mistakes")}
                className="text-slate-400 hover:text-white"
              >
                Mistake Redemption Mocks
              </button>
            </li>
            <li>
              <button
                onClick={() => onNavigateTab("formulas")}
                className="text-slate-400 hover:text-white"
              >
                Formula Cheat Sheet
              </button>
            </li>
          </ul>
        </div>

        {/* Column 3: Brand Collaborations */}
        <div className="space-y-3 lg:col-span-3">
          <h4 className="text-xs font-extrabold uppercase tracking-wider text-white">
            Connect & Brand Collaborations
          </h4>
          <p className="text-xs leading-relaxed text-slate-400">
            Are you an EdTech platform, GATE coaching institute, publisher, or tech brand? Sponsor our Dashboard, Post-Test Insights, or Formula Guides.
          </p>
        </div>

        {/* Column 4: Direct Feedback & Brand Inquiry Form */}
        <div className="lg:col-span-4">
          <div className="rounded-2xl border border-slate-700 bg-slate-800/60 p-4">
            <div className="mb-2.5 flex items-center gap-2 text-xs font-extrabold text-white">
              <MessageSquare className="h-4 w-4 text-indigo-400" />
              Send Feedback or Brand Inquiry
            </div>
            <form onSubmit={handleSubmit} className="space-y-2.5 text-xs">
              <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-900 p-1 text-[11px] font-semibold">
                {[
                  { id: "feedback", label: "Feedback" },
                  { id: "brand_collab", label: "Brand Collab" },
                  { id: "bug", label: "Report Issue" },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setCategory(opt.id as typeof category)}
                    className={`rounded-md py-1.5 transition ${
                      category === opt.id
                        ? "bg-indigo-600 text-white"
                        : "text-slate-400 hover:text-white"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Name / Brand"
                  className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
                />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Your email"
                  className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <textarea
                rows={2}
                required
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder={
                  category === "brand_collab"
                    ? "Tell us about your brand campaign or sponsorship idea..."
                    : category === "bug"
                      ? "Describe the bug, wrong answer key, or UI issue..."
                      : "Share suggestions, missing topics, or mock feedback..."
                }
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
              />

              {error && <div className="text-[11px] text-rose-400">{error}</div>}
              {sent && (
                <div className="rounded-lg border border-emerald-700 bg-emerald-950/60 px-2.5 py-1.5 text-[11px] text-emerald-300">
                  Thank you! Your message was received.
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-indigo-600 py-2 text-xs font-bold text-white hover:bg-indigo-500 disabled:opacity-60"
              >
                <Send className="h-3.5 w-3.5" />
                {submitting ? "Sending..." : "Submit Message"}
              </button>
            </form>
          </div>
        </div>
      </div>

      <div className="border-t border-slate-800 bg-slate-950/50 px-4 py-4 text-center text-[11px] text-slate-500">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 sm:flex-row">
          <span>
            © {new Date().getFullYear()} GATE CS Mock Arena · Built for GATE CS &amp; Data Science Aspirants
          </span>
          {GITHUB_REPO_URL && (
            <a
              href={GITHUB_REPO_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-1.5 font-semibold text-slate-300 hover:border-slate-500 hover:text-white"
            >
              <Star className="h-3.5 w-3.5" />
              Star us on GitHub
            </a>
          )}
        </div>
      </div>
    </footer>
  );
};
