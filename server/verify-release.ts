import assert from "node:assert/strict";
import { QUESTION_BANK } from "../shared/questionBank";
import { createSeedDatabase } from "../shared/seedData";
import { evaluateAttempt, evaluateQuestion } from "../shared/scoring";
import {
  buildAptitudeDiagnosticTest,
  buildMistakeTransferQuestions,
} from "../shared/testBuilder";
import { templateToQuestion } from "../shared/parametricGenerator";
import { requiresAccountForTest } from "../shared/access";
import type { Question, UserQuestionResponse } from "../shared/types";

console.log("=== 1. Question Bank Audit ===");
assert.ok(QUESTION_BANK.length >= 60, `Expected >= 60 curated items, got ${QUESTION_BANK.length}`);
for (const q of QUESTION_BANK) {
  assert.ok(q.familyId && q.familyId.length > 0, `Missing familyId on ${q.id}`);
  assert.ok(q.subtopic && q.subtopic.length > 0, `Missing subtopic on ${q.id}`);
  if (q.subject === "DSA") {
    assert.ok(
      q.coverageTag && ["C Programming", "Data Structures", "Algorithms"].includes(q.coverageTag),
      `Missing DSA coverageTag on ${q.id}`
    );
  }
  assert.ok((q.revision ?? 0) >= 2, `Revision < 2 on ${q.id}`);
  assert.ok((q.detailedSolution ?? q.explanation).trim().length >= 40, `Short explanation on ${q.id}`);
  const hydrated = templateToQuestion(q, 1, "curated");
  assert.ok((hydrated.detailedSolution ?? "").trim().length >= 70, `Short hydrated detailedSolution on ${q.id}`);
  if (q.type === "MCQ") {
    assert.ok(q.options && q.options.length === 4, `MCQ ${q.id} must have 4 options`);
    const keys = new Set<string>(q.options.map((o) => o.key));
    assert.ok(keys.has(String(q.correctAnswer)), `MCQ ${q.id} invalid correctAnswer ${q.correctAnswer}`);
  } else if (q.type === "MSQ") {
    assert.ok(q.options && q.options.length === 4, `MSQ ${q.id} must have 4 options`);
    assert.ok(Array.isArray(q.correctAnswer) && q.correctAnswer.length >= 1, `MSQ ${q.id} needs array answer`);
    const keys = new Set<string>(q.options.map((o) => o.key));
    for (const ans of q.correctAnswer) {
      assert.ok(keys.has(ans), `MSQ ${q.id} invalid option key ${ans}`);
    }
  } else if (q.type === "NAT") {
    assert.ok(Number.isFinite(Number(q.correctAnswer)), `NAT ${q.id} answer not finite: ${q.correctAnswer}`);
  }
}
console.log(`PASS: All ${QUESTION_BANK.length} QUESTION_BANK items valid.`);

console.log("=== 2. Guest Aptitude Diagnostic (12-Slot, 20M) Audit ===");
const gaDiag = buildAptitudeDiagnosticTest({
  id: "topic-mock-ga",
  seed: 12345,
  createdAt: new Date().toISOString(),
});
assert.equal(gaDiag.questions.length, 12, "GA diagnostic must have 12 questions");
assert.equal(gaDiag.totalMarks, 20, "GA diagnostic must total 20 marks");
assert.equal(requiresAccountForTest(gaDiag), false, "GA diagnostic must remain free for guests");
const gaFamilies = new Set(gaDiag.questions.map((q) => q.familyId));
assert.equal(gaFamilies.size, 12, "GA diagnostic must have 12 unique families");
const svgCount = gaDiag.questions.filter((q) => Boolean(q.diagramSvg)).length;
assert.equal(svgCount, 2, `GA diagnostic must include 2 spatial SVG diagrams, got ${svgCount}`);
console.log("PASS: GA Diagnostic has 12 slots, 20 marks, 12 unique families, 2 SVGs, guest-accessible.");

console.log("=== 3. Full Mock #16..#18 Blueprint & Non-Repetition Audit ===");
const seedDb = createSeedDatabase();
for (const idx of [16, 17, 18]) {
  const t = seedDb.tests.find((x) => x.id === `full-mock-${idx}`);
  assert.ok(t, `Missing full-mock-${idx}`);
  assert.ok(!t.title.includes("(Ready to Attempt)"), `Redundant suffix found in ${t.title}`);
  assert.equal(t.questions.length, 65, `full-mock-${idx} must have 65 questions`);
  assert.equal(t.totalMarks, 100, `full-mock-${idx} must total 100 marks`);

  const oneMarks = t.questions.filter((q) => q.marks === 1);
  const twoMarks = t.questions.filter((q) => q.marks === 2);
  assert.equal(oneMarks.length, 30, `full-mock-${idx} must have 30 x 1M, got ${oneMarks.length}`);
  assert.equal(twoMarks.length, 35, `full-mock-${idx} must have 35 x 2M, got ${twoMarks.length}`);

  const gaQs = t.questions.filter((q) => q.subject === "GA");
  const gaMarks = gaQs.reduce((s, q) => s + q.marks, 0);
  const emDmsMarks = t.questions
    .filter((q) => q.subject === "EM" || q.subject === "DMS")
    .reduce((s, q) => s + q.marks, 0);
  const coreCsMarks = t.questions
    .filter((q) => !["GA", "EM", "DMS"].includes(q.subject))
    .reduce((s, q) => s + q.marks, 0);

  assert.equal(gaQs.length, 10, `full-mock-${idx} GA count must be 10`);
  assert.equal(gaMarks, 15, `full-mock-${idx} GA marks must be 15, got ${gaMarks}`);
  assert.equal(emDmsMarks, 13, `full-mock-${idx} EM+DMS marks must be 13, got ${emDmsMarks}`);
  assert.equal(coreCsMarks, 72, `full-mock-${idx} Core CS marks must be 72, got ${coreCsMarks}`);

  const prompts = new Set(t.questions.map((q) => q.prompt));
  const families = new Set(t.questions.map((q) => q.familyId).filter(Boolean));
  assert.equal(prompts.size, 65, `full-mock-${idx} has duplicate prompts (${prompts.size}/65)`);
  assert.equal(families.size, 65, `full-mock-${idx} has duplicate families (${families.size}/65)`);

  // Ensure every question satisfies GATE negative marking rules and valid answers
  for (const q of t.questions) {
    if (q.type === "MCQ") {
      const expectedNeg = q.marks === 1 ? 1 / 3 : 2 / 3;
      assert.ok(
        Math.abs(q.negativeMarks - expectedNeg) < 1e-6,
        `Invalid negative mark on ${q.id}: ${q.negativeMarks}`
      );
    } else {
      assert.equal(q.negativeMarks, 0, `MSQ/NAT ${q.id} must have 0 negative marks`);
    }
  }
}
console.log("PASS: Full Mocks #16-#18 exact 30x1M + 35x2M = 100M (15 GA + 13 EM/DMS + 72 CS), 65/65 unique families.");

console.log("=== 4. Scoring Contract & Worked Example Exclusion Audit ===");
const resp = (answer: string | string[]): UserQuestionResponse => ({
  answer,
  status: "answered",
  timeSpentSec: 30,
});

const msqQ: Question = {
  id: "test-msq",
  qNo: 1,
  section: "Technical & Engineering Mathematics",
  subject: "OS",
  topic: "Test MSQ",
  type: "MSQ",
  marks: 2,
  negativeMarks: 0,
  difficulty: "Medium",
  prompt: "MSQ test",
  options: [
    { key: "A", text: "1" },
    { key: "B", text: "2" },
    { key: "C", text: "3" },
    { key: "D", text: "4" },
  ],
  correctAnswer: ["A", "C"],
  explanation: "A and C",
  detailedSolution: "Detailed A and C",
};
assert.equal(evaluateQuestion(msqQ, resp(["A", "C"])).marksAwarded, 2);
assert.equal(evaluateQuestion(msqQ, resp(["A"])).marksAwarded, 0, "MSQ partial must score 0");
assert.equal(evaluateQuestion(msqQ, resp(["A", "B", "C"])).marksAwarded, 0, "MSQ extra must score 0");

const natQ: Question = {
  id: "test-nat",
  qNo: 2,
  section: "Technical & Engineering Mathematics",
  subject: "CN",
  topic: "Test NAT",
  type: "NAT",
  marks: 2,
  negativeMarks: 0,
  difficulty: "Medium",
  prompt: "NAT test",
  correctAnswer: "16.67",
  natTolerance: 0.05,
  explanation: "16.67",
  detailedSolution: "Detailed 16.67",
};
assert.equal(evaluateQuestion(natQ, resp("16.72")).outcome, "correct", "NAT boundary upper must pass");
assert.equal(evaluateQuestion(natQ, resp("16.62")).outcome, "correct", "NAT boundary lower must pass");
assert.equal(evaluateQuestion(natQ, resp("16.80")).outcome, "wrong", "NAT outside must fail");
assert.equal(evaluateQuestion(natQ, resp("16.80")).marksAwarded, 0, "NAT wrong must have 0 negative");

const workedQ: Question = {
  ...msqQ,
  id: "test-worked",
  qNo: 3,
  isWorkedExample: true,
};
const mcqWrongQs: Question[] = [1, 2, 3].map((i) => ({
  id: `mcq-w-${i}`,
  qNo: 3 + i,
  section: "General Aptitude",
  subject: "GA",
  topic: "Neg",
  type: "MCQ",
  marks: 1,
  negativeMarks: 1 / 3,
  difficulty: "Easy",
  prompt: `Q${i}`,
  options: [
    { key: "A", text: "1" },
    { key: "B", text: "2" },
    { key: "C", text: "3" },
    { key: "D", text: "4" },
  ],
  correctAnswer: "A",
  explanation: "A",
  detailedSolution: "Detailed A",
}));
const attemptResp: Record<string, UserQuestionResponse> = {
  "test-msq": resp(["A", "C"]),
  "test-worked": resp(["A", "C"]),
  "mcq-w-1": resp("B"),
  "mcq-w-2": resp("B"),
  "mcq-w-3": resp("B"),
};
const evalSummary = evaluateAttempt([msqQ, natQ, workedQ, ...mcqWrongQs], attemptResp);
assert.equal(evalSummary.totalQuestions, 5, "Worked example must be excluded from totalQuestions");
assert.equal(evalSummary.totalMarks, 7, "Worked example must be excluded from totalMarks");
assert.equal(evalSummary.obtainedMarks, 1, "2 - 3*(1/3) must equal exact 1.00");
console.log("PASS: MSQ all-or-nothing, NAT tolerance, rational negative sum, worked-example exclusion.");

console.log("=== 5. Mistake Transfer Progression Mode Audit ===");
const transferItems = buildMistakeTransferQuestions({
  testId: "transfer-test",
  mistakes: seedDb.tests[15].questions.slice(0, 3),
  seed: 999,
  maxTriplets: 3,
});
assert.equal(transferItems.length, 9, "3 mistakes -> 9 transfer items (Worked + Matched + Unseen)");
assert.equal(transferItems[0].isWorkedExample, true);
assert.equal(transferItems[1].isWorkedExample, undefined);
assert.equal(transferItems[2].isWorkedExample, undefined);
assert.notEqual(transferItems[0].familyId, transferItems[2].familyId, "Unseen transfer must use new family");
console.log("PASS: Transfer progression produces Worked -> Matched -> Unseen triplets cleanly.");

console.log("=== 6. Historical Preservation Audit (naveen5070) ===");
assert.equal(seedDb.attempts.length, 15, "All 15 historical attempts must remain seeded");
for (const a of seedDb.attempts) {
  const weakCorrect = a.summary.subjectBreakdown
    .filter((b) => ["EM", "CN", "COA", "DMS"].includes(b.subject))
    .reduce((s, b) => s + b.correct, 0);
  assert.equal(weakCorrect, 0, `${a.testTitle} weak subjects must stay 0 correct`);
  assert.ok(
    a.summary.aptitudeMarks >= 11 && a.summary.aptitudeMarks <= 13,
    `${a.testTitle} GA marks out of [11, 13]: ${a.summary.aptitudeMarks}`
  );
}
console.log("PASS: All 15 historical attempts match exact band/GA/weak targets.");
console.log("ALL RELEASE GATES PASSED.");
