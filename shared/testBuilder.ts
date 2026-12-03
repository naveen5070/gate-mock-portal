import { createRng, generateParametricQuestion, templateToQuestion } from "./parametricGenerator";
import { SUBJECT_META } from "./scoring";
import type { MockTest, Question, QuestionTemplate, SubjectCode, TestCategory } from "./types";

const FULL_BLUEPRINT_1M: { subject: SubjectCode; count: number }[] = [
  { subject: "DSA", count: 4 },
  { subject: "DLD", count: 2 },
  { subject: "OS", count: 3 },
  { subject: "DBMS", count: 3 },
  { subject: "TOC", count: 2 },
  { subject: "CD", count: 2 },
  { subject: "EM", count: 2 },
  { subject: "DMS", count: 3 },
  { subject: "COA", count: 2 },
  { subject: "CN", count: 2 },
];

const FULL_BLUEPRINT_2M: { subject: SubjectCode; count: number }[] = [
  { subject: "DSA", count: 6 },
  { subject: "DLD", count: 2 },
  { subject: "OS", count: 3 },
  { subject: "DBMS", count: 3 },
  { subject: "TOC", count: 3 },
  { subject: "CD", count: 2 },
  { subject: "EM", count: 2 },
  { subject: "DMS", count: 3 },
  { subject: "COA", count: 3 },
  { subject: "CN", count: 3 },
];

function shuffleWithRng<T>(rng: () => number, items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
function pickQuestionsForSlot(
  rng: () => number,
  usedPrompts: Set<string>,
  subject: SubjectCode,
  marks: 1 | 2,
  count: number,
  testId: string,
  startIdx: number,
  seedBase: number
): { tpl: QuestionTemplate; source: "parametric" }[] {
  const picked: { tpl: QuestionTemplate; source: "parametric" }[] = [];
  let attemptOffset = 0;
  while (picked.length < count) {
    attemptOffset += 1;
    const qUid = `${testId}-q${startIdx + picked.length}`;
    const qSeed = seedBase * 97 + (startIdx + picked.length) * 31 + attemptOffset * 13;
    const gen = generateParametricQuestion(subject, marks, qSeed, qUid);
    if (!usedPrompts.has(gen.prompt) || attemptOffset > 8) {
      usedPrompts.add(gen.prompt);
      picked.push({ tpl: gen, source: "parametric" });
    }
  }

  return picked;
}

export function buildFullLengthTest(opts: {
  id: string;
  title: string;
  subtitle: string;
  source: "imported" | "parametric" | "llm";
  category?: TestCategory;
  sourceLabel?: string;
  seed: number;
  createdAt: string;
}): MockTest {
  const rng = createRng(opts.seed);
  const usedPrompts = new Set<string>();
  const questions: Question[] = [];
  let qNo = 1;

  // Q1 - Q5: GA 1-mark
  for (const item of pickQuestionsForSlot(rng, usedPrompts, "GA", 1, 5, opts.id, qNo, opts.seed)) {
    questions.push(templateToQuestion(item.tpl, qNo++, item.source));
  }
  // Q6 - Q10: GA 2-mark
  for (const item of pickQuestionsForSlot(rng, usedPrompts, "GA", 2, 5, opts.id, qNo, opts.seed)) {
    questions.push(templateToQuestion(item.tpl, qNo++, item.source));
  }

  // Q11 - Q35: Technical 1-mark (25 questions)
  const tech1mPool: { tpl: QuestionTemplate; source: "parametric" }[] = [];
  for (const slot of FULL_BLUEPRINT_1M) {
    const items = pickQuestionsForSlot(
      rng,
      usedPrompts,
      slot.subject,
      1,
      slot.count,
      opts.id,
      qNo + tech1mPool.length,
      opts.seed + 1000
    );
    tech1mPool.push(...items);
  }
  for (const item of shuffleWithRng(rng, tech1mPool)) {
    const tpl = { ...item.tpl, id: `${opts.id}-q${qNo}` };
    questions.push(templateToQuestion(tpl, qNo++, item.source));
  }

  // Q36 - Q65: Technical 2-mark (30 questions)
  const tech2mPool: { tpl: QuestionTemplate; source: "parametric" }[] = [];
  for (const slot of FULL_BLUEPRINT_2M) {
    const items = pickQuestionsForSlot(
      rng,
      usedPrompts,
      slot.subject,
      2,
      slot.count,
      opts.id,
      qNo + tech2mPool.length,
      opts.seed + 2000
    );
    tech2mPool.push(...items);
  }
  for (const item of shuffleWithRng(rng, tech2mPool)) {
    const tpl = { ...item.tpl, id: `${opts.id}-q${qNo}` };
    questions.push(templateToQuestion(tpl, qNo++, item.source));
  }

  const totalMarks = questions.reduce((sum, q) => sum + q.marks, 0);

  return {
    id: opts.id,
    title: opts.title,
    subtitle: opts.subtitle,
    kind: "full",
    category: opts.category ?? "full",
    subject: "ALL",
    source: opts.source,
    sourceLabel: opts.sourceLabel,
    ownerUserId: null,
    durationMinutes: 180,
    totalMarks,
    questions,
    createdAt: opts.createdAt,
  };
}

export function buildSubjectTest(opts: {
  id: string;
  title?: string;
  subtitle?: string;
  subject: SubjectCode;
  questionCount?: number;
  source?: "parametric" | "llm";
  category?: TestCategory;
  sourceLabel?: string;
  seed: number;
  createdAt: string;
}): MockTest {
  const count = opts.questionCount ?? 15;
  const count1M = Math.floor(count * 0.4);
  const count2M = count - count1M;
  const rng = createRng(opts.seed);
  const usedPrompts = new Set<string>();
  const questions: Question[] = [];
  let qNo = 1;

  for (const item of pickQuestionsForSlot(rng, usedPrompts, opts.subject, 1, count1M, opts.id, qNo, opts.seed)) {
    questions.push(templateToQuestion(item.tpl, qNo++, item.source));
  }
  for (const item of pickQuestionsForSlot(rng, usedPrompts, opts.subject, 2, count2M, opts.id, qNo, opts.seed + 500)) {
    questions.push(templateToQuestion(item.tpl, qNo++, item.source));
  }

  const totalMarks = questions.reduce((s, q) => s + q.marks, 0);
  const meta = SUBJECT_META[opts.subject];

  return {
    id: opts.id,
    title: opts.title ?? `${meta.short} — Subject Mock Test`,
    subtitle: opts.subtitle ?? `${count} Questions · ${totalMarks} Marks · ${meta.name}`,
    kind: "subject",
    category: opts.category ?? "subject",
    subject: opts.subject,
    source: opts.source ?? "parametric",
    sourceLabel: opts.sourceLabel ?? "Parametric Subject Practice",
    ownerUserId: null,
    durationMinutes: count <= 15 ? 45 : 60,
    totalMarks,
    questions,
    createdAt: opts.createdAt,
  };
}
