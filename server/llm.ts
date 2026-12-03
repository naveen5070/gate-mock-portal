import { SUBJECT_META } from "../shared/scoring";
import { buildFullLengthTest, buildSubjectTest } from "../shared/testBuilder";
import type { LlmSettings, MockTest, Question, SubjectCode } from "../shared/types";

interface RawLlmQuestion {
  subject?: SubjectCode;
  topic?: string;
  type?: "MCQ" | "MSQ" | "NAT";
  marks?: 1 | 2;
  difficulty?: "Easy" | "Medium" | "Hard";
  prompt?: string;
  codeSnippet?: string;
  options?: { key: "A" | "B" | "C" | "D"; text: string }[];
  correctAnswer?: string | string[];
  explanation?: string;
  detailedSolution?: string;
}
async function callLlmText(settings: LlmSettings, systemPrompt: string, userPrompt: string): Promise<string> {
  const { provider, model, baseUrl } = settings;
  const apiKey = settings.apiKey?.trim() || (provider === "gemini" ? process.env.GEMINI_API_KEY?.trim() || "" : "");

  if (provider === "gemini") {
    const requestedModel = model || process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
    const modelsToTry = Array.from(
      new Set([
        requestedModel,
        process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
        "gemini-3.5-flash-lite",
        "gemini-3.1-flash-lite",
        "gemini-3.8-flash",
        "gemini-3.7-flash",
        "gemini-3.5-flash",
        "gemini-flash-latest",
      ])
    );
    const bodyPayload = JSON.stringify({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents: [{ role: "user", parts: [{ text: userPrompt }] }],
      generationConfig: {
        temperature: 0.7,
        responseMimeType: "application/json",
      },
    });

    let lastErr = "";
    for (const m of modelsToTry) {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent`;
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: bodyPayload,
      });
      if (res.ok) {
        const data = (await res.json()) as {
          candidates?: { content?: { parts?: { text?: string }[] } }[];
        };
        return data.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
      }
      lastErr = `Gemini API error (${res.status}) on ${m}: ${(await res.text()).slice(0, 260)}`;
      if (res.status !== 404 && res.status !== 429 && res.status !== 503) break;
    }
    throw new Error(lastErr);
  }

  // OpenAI-compatible (OpenAI, Groq, OpenRouter, Ollama)
  const endpointMap: Record<string, string> = {
    openai: "https://api.openai.com/v1/chat/completions",
    groq: "https://api.groq.com/openai/v1/chat/completions",
    openrouter: "https://openrouter.ai/api/v1/chat/completions",
    ollama: `${(baseUrl || "http://localhost:11434").replace(/\/$/, "")}/v1/chat/completions`,
  };
  const endpoint = baseUrl && provider !== "ollama" ? baseUrl : endpointMap[provider];
  const defaultModelMap: Record<string, string> = {
    openai: "gpt-4o-mini",
    groq: "llama-3.3-70b-versatile",
    openrouter: "google/gemini-2.0-flash-001",
    ollama: "llama3.1",
  };
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (apiKey) headers["Authorization"] = `Bearer ${apiKey}`;

  const res = await fetch(endpoint, {
    method: "POST",
    headers,
    body: JSON.stringify({
      model: model || defaultModelMap[provider],
      temperature: 0.7,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
    }),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`${provider} API error (${res.status}): ${errText.slice(0, 260)}`);
  }
  const data = (await res.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  return data.choices?.[0]?.message?.content ?? "";
}

function extractJsonArray(raw: string): RawLlmQuestion[] {
  const cleaned = raw
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();
  const start = cleaned.indexOf("[");
  const end = cleaned.lastIndexOf("]");
  const slice = start >= 0 && end > start ? cleaned.slice(start, end + 1) : cleaned;
  const parsed = JSON.parse(slice);
  if (Array.isArray(parsed)) return parsed;
  if (parsed && Array.isArray(parsed.questions)) return parsed.questions;
  return [];
}

function sanitizeQuestion(
  raw: RawLlmQuestion,
  fallbackSubject: SubjectCode,
  fallbackMarks: 1 | 2,
  qNo: number,
  testId: string
): Question | null {
  if (!raw.prompt || !raw.explanation || raw.correctAnswer === undefined) return null;
  const subject: SubjectCode =
    raw.subject && SUBJECT_META[raw.subject] ? raw.subject : fallbackSubject;
  const marks: 1 | 2 = raw.marks === 2 ? 2 : raw.marks === 1 ? 1 : fallbackMarks;
  const type = raw.type === "MSQ" || raw.type === "NAT" ? raw.type : "MCQ";

  if ((type === "MCQ" || type === "MSQ") && (!Array.isArray(raw.options) || raw.options.length !== 4)) {
    return null;
  }

  let correctAnswer: string | string[] = raw.correctAnswer;
  if (type === "MCQ") {
    const ans = String(raw.correctAnswer).trim().toUpperCase();
    if (!["A", "B", "C", "D"].includes(ans)) return null;
    correctAnswer = ans;
  } else if (type === "MSQ") {
    const arr = (Array.isArray(raw.correctAnswer)
      ? raw.correctAnswer
      : String(raw.correctAnswer).split(",")
    )
      .map((s) => s.trim().toUpperCase())
      .filter((s) => ["A", "B", "C", "D"].includes(s));
    if (arr.length === 0) return null;
    correctAnswer = Array.from(new Set(arr)).sort();
  } else {
    correctAnswer = String(raw.correctAnswer).trim();
  }

  return {
    id: `${testId}-q${qNo}`,
    qNo,
    section: subject === "GA" ? "General Aptitude" : "Technical & Engineering Mathematics",
    subject,
    topic: raw.topic || SUBJECT_META[subject].short,
    type,
    marks,
    negativeMarks: type === "MCQ" ? (marks === 1 ? 1 / 3 : 2 / 3) : 0,
    difficulty:
      raw.difficulty === "Easy" || raw.difficulty === "Hard" ? raw.difficulty : "Medium",
    prompt: raw.prompt,
    codeSnippet: raw.codeSnippet || undefined,
    options:
      type === "NAT"
        ? undefined
        : raw.options!.map((o, idx) => ({
            key: (["A", "B", "C", "D"] as const)[idx],
            text: String(o.text ?? ""),
          })),
    correctAnswer,
    explanation: raw.explanation,
    detailedSolution: raw.detailedSolution || raw.explanation,
    source: "llm",
    originBadge: "AI",
  };
}

async function generateLlmBatch(
  settings: LlmSettings,
  batchRequests: { subject: SubjectCode; marks: 1 | 2; count: number }[],
  difficultyBias: string
): Promise<RawLlmQuestion[]> {
  const specText = batchRequests
    .map(
      (b) =>
        `- ${b.count} question(s) for subject "${b.subject}" (${SUBJECT_META[b.subject].name}), ${b.marks} mark(s) each`
    )
    .join("\n");

  const systemPrompt =
    "You are a senior IIT professor setting authentic GATE CS (Computer Science & IT) exam questions. Output ONLY a valid JSON array of question objects, no markdown commentary.";

  const userPrompt = `Generate GATE CS exam questions matching this exact specification:
${specText}
Difficulty profile: ${difficultyBias}.
Mix MCQ (~70%), NAT (~20%), and MSQ (~10%).

Each object in the JSON array MUST follow this exact schema:
{
  "subject": "GA" | "EM" | "DMS" | "DLD" | "COA" | "DSA" | "TOC" | "CD" | "OS" | "DBMS" | "CN",
  "topic": "Specific GATE subtopic",
  "type": "MCQ" | "MSQ" | "NAT",
  "marks": 1 | 2,
  "difficulty": "Easy" | "Medium" | "Hard",
  "prompt": "Full unambiguous question statement",
  "codeSnippet": "Optional C/pseudocode snippet if relevant",
  "options": [{"key":"A","text":"..."},{"key":"B","text":"..."},{"key":"C","text":"..."},{"key":"D","text":"..."}],
  "correctAnswer": "A" (for MCQ) OR ["A","C"] (for MSQ) OR "42" (numeric string for NAT),
  "explanation": "1-2 sentence summary of the answer",
  "detailedSolution": "Full beginner-friendly Step 1, Step 2, Step 3 derivation explaining the underlying formula, why the correct answer holds, and why distractors fail (no skipped algebra steps)"
}
For NAT questions, omit "options". Double check every calculation so the correctAnswer is 100% mathematically verified.`;

  const rawText = await callLlmText(settings, systemPrompt, userPrompt);
  return extractJsonArray(rawText);
}

export async function generateTestWithOptionalLlm(opts: {
  kind: "full" | "subject";
  subject: SubjectCode | "ALL";
  questionCount?: number;
  title?: string;
  difficultyBias?: string;
  useLlm: boolean;
  llmSettings?: LlmSettings;
}): Promise<{ test: MockTest; llmGeneratedCount: number; warning?: string }> {
  const seed = Math.floor(Date.now() % 1000000) + Math.floor(Math.random() * 1000);
  const testId = `${opts.kind === "full" ? "full" : "subj"}-${Date.now()}`;
  const createdAt = new Date().toISOString();

  // Build baseline structured test first so every slot has exact GATE blueprint + fallback
  const baseTest =
    opts.kind === "full"
      ? buildFullLengthTest({
          id: testId,
          title: opts.title?.trim() || `GATE CS AI Full Mock (${new Date().toLocaleDateString()})`,
          subtitle: "65 Questions · 100 Marks · 180 Mins · AI-Generated & Verified",
          source: opts.useLlm ? "llm" : "parametric",
          sourceLabel: opts.useLlm ? "LLM Question Studio" : "Instant Smart Generator",
          seed,
          createdAt,
        })
      : buildSubjectTest({
          id: testId,
          title:
            opts.title?.trim() ||
            `${SUBJECT_META[opts.subject as SubjectCode].short} AI Mock (${opts.questionCount ?? 15} Qs)`,
          subject: opts.subject as SubjectCode,
          questionCount: opts.questionCount ?? 15,
          source: opts.useLlm ? "llm" : "parametric",
          sourceLabel: opts.useLlm ? "LLM Question Studio" : "Instant Smart Generator",
          seed,
          createdAt,
        });

  if (!opts.useLlm) {
    return { test: baseTest, llmGeneratedCount: 0 };
  }

  const settings: LlmSettings = opts.llmSettings ?? {
    provider: "gemini",
    apiKey: "",
    model: process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
  };
  const effectiveKey =
    settings.apiKey?.trim() || (settings.provider === "gemini" ? process.env.GEMINI_API_KEY?.trim() || "" : "");

  if (!effectiveKey && settings.provider !== "ollama") {
    return {
      test: { ...baseTest, source: "parametric", sourceLabel: "Smart Generator (No API Key)" },
      llmGeneratedCount: 0,
      warning: "No LLM API key configured — generated using built-in GATE Question Engine.",
    };
  }

  // Group slots into manageable batches of ~8-10 questions per LLM request
  let llmCount = 0;
  let warning: string | undefined;
  const replacedQuestions = [...baseTest.questions];

  try {
    const batchSize = 8;
    for (let i = 0; i < replacedQuestions.length; i += batchSize) {
      const slice = replacedQuestions.slice(i, i + batchSize);
      const grouped = new Map<string, { subject: SubjectCode; marks: 1 | 2; count: number }>();
      for (const q of slice) {
        const key = `${q.subject}:${q.marks}`;
        const existing = grouped.get(key);
        if (existing) existing.count += 1;
        else grouped.set(key, { subject: q.subject, marks: q.marks, count: 1 });
      }

      const rawBatch = await generateLlmBatch(
        settings,
        Array.from(grouped.values()),
        opts.difficultyBias || "Authentic GATE CS (Medium-Hard mix)"
      );

      // Match returned questions back to slots in slice
      const usedIdx = new Set<number>();
      for (let sIdx = 0; sIdx < slice.length; sIdx++) {
        const target = slice[sIdx];
        let matchIdx = rawBatch.findIndex(
          (r, idx) => !usedIdx.has(idx) && r.subject === target.subject && r.marks === target.marks
        );
        if (matchIdx === -1) {
          matchIdx = rawBatch.findIndex((r, idx) => !usedIdx.has(idx) && r.subject === target.subject);
        }
        if (matchIdx === -1) {
          matchIdx = rawBatch.findIndex((_, idx) => !usedIdx.has(idx));
        }
        if (matchIdx !== -1) {
          usedIdx.add(matchIdx);
          const sanitized = sanitizeQuestion(
            rawBatch[matchIdx],
            target.subject,
            target.marks,
            target.qNo,
            testId
          );
          if (sanitized) {
            replacedQuestions[i + sIdx] = sanitized;
            llmCount += 1;
          }
        }
      }
    }
  } catch (err) {
    warning =
      err instanceof Error
        ? `Partial LLM generation (${llmCount}/${replacedQuestions.length} from LLM, remainder auto-filled): ${err.message}`
        : "LLM generation partially fell back to built-in engine.";
  }

  return {
    test: {
      ...baseTest,
      source: llmCount > 0 ? "llm" : "parametric",
      sourceLabel:
        llmCount > 0
          ? `LLM (${settings.provider}) · ${llmCount}/${replacedQuestions.length} AI Qs`
          : "Smart Generator Fallback",
      questions: replacedQuestions,
      totalMarks: replacedQuestions.reduce((sum, q) => sum + q.marks, 0),
    },
    llmGeneratedCount: llmCount,
    warning,
  };
}

export async function explainQuestionWithLlm(
  settings: LlmSettings,
  question: Question,
  userDoubt?: string
): Promise<string> {
  const systemPrompt =
    "You are an expert GATE CS tutor. Explain clearly, step-by-step, using crisp formulas and intuition. Output JSON: {\"explanation\": \"...\"}.";
  const userPrompt = `Question (${question.subject}, ${question.marks} Marks, ${question.type}):
${question.prompt}
${question.codeSnippet ? `\nCode:\n${question.codeSnippet}\n` : ""}
${question.options ? question.options.map((o) => `${o.key}) ${o.text}`).join("\n") : ""}
Official Answer: ${JSON.stringify(question.correctAnswer)}
${userDoubt ? `Student question/doubt: ${userDoubt}` : "Provide a detailed step-by-step walkthrough and common traps to avoid."}`;

  const raw = await callLlmText(settings, systemPrompt, userPrompt);
  try {
    const parsed = JSON.parse(raw) as { explanation?: string };
    return parsed.explanation || raw;
  } catch {
    return raw;
  }
}

export async function generateMistakeTwinQuestions(opts: {
  settings: LlmSettings;
  seedMistakes: Question[];
  testId: string;
  startQNo: number;
}): Promise<Question[]> {
  const out: Question[] = [];
  const batchSize = 8;
  for (let i = 0; i < opts.seedMistakes.length; i += batchSize) {
    const slice = opts.seedMistakes.slice(i, i + batchSize);
    const itemsSummary = slice
      .map(
        (q, idx) =>
          `${idx + 1}) [${q.subject} | ${q.marks}M | ${q.type} | Topic: ${q.topic}] ${q.prompt.slice(0, 180)}`
      )
      .join("\n");

    const systemPrompt =
      "You are an expert GATE CS tutor. Output ONLY a JSON array of fresh isomorphic practice questions targeting a student's past mistakes, with detailed step-by-step solutions.";
    const userPrompt = `The student previously got these ${slice.length} GATE CS questions wrong. For EACH item, generate 1 brand-new isomorphic question testing the EXACT same concept/trap with different numbers, code values, or phrasing so they cannot rely on memorization:

${itemsSummary}

Return a JSON array of ${slice.length} objects with:
{
  "subject": "...", "topic": "...", "type": "MCQ"|"MSQ"|"NAT", "marks": 1|2, "difficulty": "Medium",
  "prompt": "...", "codeSnippet": "...",
  "options": [{"key":"A","text":"..."},{"key":"B","text":"..."},{"key":"C","text":"..."},{"key":"D","text":"..."}],
  "correctAnswer": "...",
  "explanation": "Short summary",
  "detailedSolution": "Complete Step 1, Step 2, Step 3 walkthrough explaining every step clearly"
}`;

    const rawText = await callLlmText(opts.settings, systemPrompt, userPrompt);
    const parsed = extractJsonArray(rawText);
    for (let j = 0; j < slice.length; j++) {
      const orig = slice[j];
      const rq = parsed[j];
      if (!rq) continue;
      const sanitized = sanitizeQuestion(
        rq,
        orig.subject,
        orig.marks,
        opts.startQNo + out.length,
        opts.testId
      );
      if (sanitized) out.push(sanitized);
    }
  }
  return out;
}

export async function generatePersonalizedCheatSheet(opts: {
  settings: LlmSettings;
  mistakes: { subject: SubjectCode; topic: string; wrongCount: number; prompt: string; explanation: string }[];
}): Promise<{
  summary: string;
  items: {
    subject: SubjectCode;
    topic: string;
    formulaOrRule: string;
    whyYouMissedIt: string;
    stepByStepChecklist: string;
  }[];
}> {
  const top = opts.mistakes.slice(0, 12);
  const listText = top
    .map(
      (m, idx) =>
        `${idx + 1}. [${m.subject} | Missed ${m.wrongCount}x | Topic: ${m.topic}] Q: ${m.prompt.slice(
          0,
          140
        )} | Key Solution: ${m.explanation.slice(0, 140)}`
    )
    .join("\n");

  const systemPrompt =
    "You are an IIT GATE CS mentor creating a personalized pre-exam formula & trap cheat sheet from a student's actual past mistakes. Output ONLY valid JSON.";
  const userPrompt = `Based on these real questions the student got wrong, build a crisp personalized cheat sheet targeting their weak spots:

${listText}

Return JSON with this exact shape:
{
  "summary": "2-sentence diagnosis of their biggest recurring score leaks and how to fix them",
  "items": [
    {
      "subject": "EM|DMS|COA|CN|DSA|DLD|OS|DBMS|TOC|CD|GA",
      "topic": "Topic name",
      "formulaOrRule": "Exact formula, theorem, or decision rule",
      "whyYouMissedIt": "Common trap or conceptual gap causing errors on this topic",
      "stepByStepChecklist": "Step 1 -> Step 2 -> Step 3 verification checklist"
    }
  ]
}`;

  const rawText = await callLlmText(opts.settings, systemPrompt, userPrompt);
  const cleaned = rawText
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();
  const parsed = JSON.parse(cleaned) as {
    summary?: string;
    items?: {
      subject: SubjectCode;
      topic: string;
      formulaOrRule: string;
      whyYouMissedIt: string;
      stepByStepChecklist: string;
    }[];
  };
  return {
    summary:
      parsed.summary ||
      "Focus on these high-frequency mistake topics before attempting your next full mock.",
    items: Array.isArray(parsed.items) ? parsed.items : [],
  };
}
