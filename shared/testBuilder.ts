import { QUESTION_BANK } from "./questionBank";
import { createRng, generateParametricQuestion, templateToQuestion } from "./parametricGenerator";
import { SUBJECT_META } from "./scoring";
import type { MockTest, Question, QuestionTemplate, SubjectCode, TestCategory } from "./types";

// Page 1 Blueprint: 65 Qs, 100 Marks = 10 GA (15M) + 13M EM/DMS (9 Qs) + 72M Core CS (46 Qs)
// Total 1M = 5 (GA) + 5 (EM+DMS) + 20 (Core CS) = 30 one-mark questions
// Total 2M = 5 (GA) + 4 (EM+DMS) + 26 (Core CS) = 35 two-mark questions
const FULL_BLUEPRINT_1M: { subject: SubjectCode; count: number }[] = [
  { subject: "EM", count: 2 },
  { subject: "DMS", count: 3 },
  { subject: "DSA", count: 4 },
  { subject: "DLD", count: 2 },
  { subject: "COA", count: 3 },
  { subject: "TOC", count: 2 },
  { subject: "CD", count: 2 },
  { subject: "OS", count: 3 },
  { subject: "DBMS", count: 2 },
  { subject: "CN", count: 2 },
];

const FULL_BLUEPRINT_2M: { subject: SubjectCode; count: number }[] = [
  { subject: "EM", count: 2 },
  { subject: "DMS", count: 2 },
  { subject: "DSA", count: 6 },
  { subject: "DLD", count: 2 },
  { subject: "COA", count: 3 },
  { subject: "TOC", count: 3 },
  { subject: "CD", count: 2 },
  { subject: "OS", count: 4 },
  { subject: "DBMS", count: 3 },
  { subject: "CN", count: 3 },
];

// Page 2 Blueprint: 12-slot, 20-mark Guest Aptitude Diagnostic (4×1M + 8×2M)
const GA_DIAGNOSTIC_FAMILY_ORDER: { familyId: string; marks: 1 | 2 }[] = [
  { familyId: "ga-grammar-head-noun", marks: 1 },
  { familyId: "ga-vocab-contrast", marks: 1 },
  { familyId: "ga-quant-changed-base", marks: 1 },
  { familyId: "ga-spatial-rotate-shape", marks: 1 },
  { familyId: "ga-reading-conclusion", marks: 2 },
  { familyId: "ga-table-rate-compare", marks: 2 },
  { familyId: "ga-motion-delayed-departure", marks: 2 },
  { familyId: "ga-logic-ordering", marks: 2 },
  { familyId: "ga-sets-overlap-bound", marks: 2 },
  { familyId: "ga-avg-unequal-subgroups", marks: 2 },
  { familyId: "ga-spatial-paper-fold", marks: 2 },
  { familyId: "ga-prob-without-replacement", marks: 2 },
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
  usedFamilies: Set<string>,
  subject: SubjectCode,
  marks: 1 | 2,
  count: number,
  testId: string,
  startIdx: number,
  seedBase: number,
  allowSecondItemPerFamily = false
): { tpl: QuestionTemplate; source: "curated" | "parametric" }[] {
  const picked: { tpl: QuestionTemplate; source: "curated" | "parametric" }[] = [];

  // 1. Prefer audited bank items with unseen familyId
  const bankCandidates = shuffleWithRng(
    rng,
    QUESTION_BANK.filter((q) => q.subject === subject && q.marks === marks)
  );
  for (const item of bankCandidates) {
    if (picked.length >= count) break;
    if (usedFamilies.has(item.familyId) || usedPrompts.has(item.prompt)) continue;
    usedFamilies.add(item.familyId);
    usedPrompts.add(item.prompt);
    picked.push({
      tpl: { ...item, id: `${testId}-q${startIdx + picked.length}` },
      source: "curated",
    });
  }

  // 2. Fill remaining slots with distinct parametric families
  for (let slot = 0; slot < 8 && picked.length < count; slot++) {
    const qUid = `${testId}-q${startIdx + picked.length}`;
    const qSeed = seedBase * 97 + (startIdx + picked.length) * 31 + slot * 17;
    const gen = generateParametricQuestion(subject, marks, qSeed, qUid, slot);
    if (usedFamilies.has(gen.familyId) || usedPrompts.has(gen.prompt)) continue;
    usedFamilies.add(gen.familyId);
    usedPrompts.add(gen.prompt);
    picked.push({ tpl: gen, source: "parametric" });
  }

  // 3. Only for single-subject drills where count > unique families, allow 1 extra non-duplicate prompt variant
  if (allowSecondItemPerFamily && picked.length < count) {
    let attemptOffset = 0;
    while (picked.length < count && attemptOffset < 24) {
      attemptOffset += 1;
      const qUid = `${testId}-q${startIdx + picked.length}`;
      const qSeed = seedBase * 131 + (startIdx + picked.length) * 53 + attemptOffset * 19;
      const gen = generateParametricQuestion(subject, marks, qSeed, qUid, attemptOffset);
      if (!usedPrompts.has(gen.prompt)) {
        usedPrompts.add(gen.prompt);
        picked.push({ tpl: gen, source: "parametric" });
      }
    }
  }

  return picked;
}

export function buildAptitudeDiagnosticTest(opts: {
  id: string;
  title?: string;
  subtitle?: string;
  category?: TestCategory;
  sourceLabel?: string;
  seed?: number;
  createdAt: string;
}): MockTest {
  const questions: Question[] = [];
  let qNo = 1;
  for (const slot of GA_DIAGNOSTIC_FAMILY_ORDER) {
    const found = QUESTION_BANK.find((q) => q.familyId === slot.familyId);
    if (found) {
      questions.push(
        templateToQuestion({ ...found, id: `${opts.id}-q${qNo}` }, qNo, "curated")
      );
      qNo += 1;
    }
  }
  const totalMarks = questions.reduce((s, q) => s + q.marks, 0);
  return {
    id: opts.id,
    title: opts.title ?? "Aptitude — Diagnostic Blueprint",
    subtitle:
      opts.subtitle ??
      `${questions.length} Distinct Reasoning Tasks · ${totalMarks} Marks · Spatial, Data & Quant`,
    kind: "subject",
    category: opts.category ?? "repeated",
    subject: "GA",
    source: "parametric",
    sourceLabel: opts.sourceLabel ?? "Diagnostic Blueprint",
    ownerUserId: null,
    durationMinutes: 30,
    totalMarks,
    questions,
    createdAt: opts.createdAt,
  };
}

export function buildFullLengthTest(opts: {
  id: string;
  title: string;
  subtitle: string;
  source: MockTest["source"];
  category?: TestCategory;
  sourceLabel?: string;
  seed: number;
  createdAt: string;
}): MockTest {
  const rng = createRng(opts.seed);
  const usedPrompts = new Set<string>();
  const usedFamilies = new Set<string>();
  const questions: Question[] = [];
  let qNo = 1;

  // Q1 - Q5: GA 1-mark
  for (const item of pickQuestionsForSlot(
    rng,
    usedPrompts,
    usedFamilies,
    "GA",
    1,
    5,
    opts.id,
    qNo,
    opts.seed
  )) {
    questions.push(templateToQuestion(item.tpl, qNo++, item.source));
  }
  // Q6 - Q10: GA 2-mark
  for (const item of pickQuestionsForSlot(
    rng,
    usedPrompts,
    usedFamilies,
    "GA",
    2,
    5,
    opts.id,
    qNo,
    opts.seed + 50
  )) {
    questions.push(templateToQuestion(item.tpl, qNo++, item.source));
  }

  // Q11 - Q35: Technical 1-mark (25 questions)
  const tech1mPool: { tpl: QuestionTemplate; source: "curated" | "parametric" }[] = [];
  for (const slot of FULL_BLUEPRINT_1M) {
    const items = pickQuestionsForSlot(
      rng,
      usedPrompts,
      usedFamilies,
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
  const tech2mPool: { tpl: QuestionTemplate; source: "curated" | "parametric" }[] = [];
  for (const slot of FULL_BLUEPRINT_2M) {
    const items = pickQuestionsForSlot(
      rng,
      usedPrompts,
      usedFamilies,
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
  source?: MockTest["source"];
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
  const usedFamilies = new Set<string>();
  const questions: Question[] = [];
  let qNo = 1;

  for (const item of pickQuestionsForSlot(
    rng,
    usedPrompts,
    usedFamilies,
    opts.subject,
    1,
    count1M,
    opts.id,
    qNo,
    opts.seed,
    true
  )) {
    questions.push(templateToQuestion(item.tpl, qNo++, item.source));
  }
  for (const item of pickQuestionsForSlot(
    rng,
    usedPrompts,
    usedFamilies,
    opts.subject,
    2,
    count2M,
    opts.id,
    qNo,
    opts.seed + 500,
    true
  )) {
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
    sourceLabel: opts.sourceLabel ?? "GATE Subject Practice",
    ownerUserId: null,
    durationMinutes: count <= 15 ? 45 : 60,
    totalMarks,
    questions,
    createdAt: opts.createdAt,
  };
}

/**
 * Builds a 3-stage Transfer Progression set for a user's past mistakes:
 * 1) Worked Example (unscored study card) -> 2) Matched Practice -> 3) Unseen Transfer Item
 */
export function buildMistakeTransferQuestions(opts: {
  testId: string;
  mistakes: Question[];
  seed: number;
  maxTriplets?: number;
}): Question[] {
  const rng = createRng(opts.seed);
  const usedPrompts = new Set<string>();
  const usedFamilies = new Set<string>();
  const out: Question[] = [];
  let qNo = 1;

  // Deduplicate source mistakes by familyId/prompt
  const selectedSeeds: Question[] = [];
  for (const q of opts.mistakes) {
    if (selectedSeeds.length >= (opts.maxTriplets ?? 6)) break;
    if (usedPrompts.has(q.prompt)) continue;
    if (q.familyId && usedFamilies.has(q.familyId)) continue;
    usedPrompts.add(q.prompt);
    if (q.familyId) usedFamilies.add(q.familyId);
    selectedSeeds.push(q);
  }

  selectedSeeds.forEach((seedQ, idx) => {
    // 1. Worked Example (unscored study card)
    out.push({
      ...seedQ,
      id: `${opts.testId}-q${qNo}`,
      qNo: qNo++,
      isWorkedExample: true,
      originBadge: "WORKED",
    });

    // 2. Matched Practice (same subject & marks, fresh variant or matched family)
    let matched: Question | null = null;
    for (let slot = 0; slot < 8; slot++) {
      const gen = generateParametricQuestion(
        seedQ.subject,
        seedQ.marks,
        opts.seed + idx * 71 + slot * 13,
        `${opts.testId}-q${qNo}`,
        slot
      );
      if (!usedPrompts.has(gen.prompt)) {
        usedPrompts.add(gen.prompt);
        if (gen.familyId) usedFamilies.add(gen.familyId);
        matched = templateToQuestion(gen, qNo++, "parametric");
        break;
      }
    }
    if (matched) out.push(matched);

    // 3. Unseen Transfer Item (different familyId from curated bank or parametric)
    const unseenBank = shuffleWithRng(
      rng,
      QUESTION_BANK.filter(
        (c) =>
          c.subject === seedQ.subject &&
          !usedFamilies.has(c.familyId) &&
          !usedPrompts.has(c.prompt)
      )
    )[0];
    if (unseenBank) {
      usedFamilies.add(unseenBank.familyId);
      usedPrompts.add(unseenBank.prompt);
      out.push(
        templateToQuestion(
          { ...unseenBank, id: `${opts.testId}-q${qNo}` },
          qNo++,
          "curated"
        )
      );
    } else {
      for (let slot = 0; slot < 8; slot++) {
        const gen = generateParametricQuestion(
          seedQ.subject,
          seedQ.marks,
          opts.seed + idx * 149 + slot * 29 + 5000,
          `${opts.testId}-q${qNo}`,
          slot
        );
        if (!usedFamilies.has(gen.familyId) && !usedPrompts.has(gen.prompt)) {
          usedFamilies.add(gen.familyId);
          usedPrompts.add(gen.prompt);
          out.push(templateToQuestion(gen, qNo++, "parametric"));
          break;
        }
      }
    }
  });

  return out;
}
