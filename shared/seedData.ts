import { createRng } from "./parametricGenerator";
import { SUBJECT_META, evaluateAttempt } from "./scoring";
import {
  buildAptitudeDiagnosticTest,
  buildFullLengthTest,
  buildSubjectTest,
} from "./testBuilder";
import type {
  MockTest,
  PortalDatabase,
  Question,
  SubjectCode,
  TestAttempt,
  UserQuestionResponse,
} from "./types";

interface HistoricalSpec {
  index: number;
  title: string;
  sourceLabel: string;
  daysAgo: number;
  targetTotalThirds: number; // score * 3
  targetGaThirds: number; // 11..13 * 3
  targetWeakNegativeThirds: number; // <= 0, e.g. -5 means -1.67
  maxStrongWrongCount: number;
  durationMin: number;
}

// 15 realistic imported mocks mixed high-low / low-low-high across 33-57:
// 10 in 40-50, 1 in 30-35 (33.67), 1 at ~37 (37.33), 1 at ~39 (39.67), 1 in 52-53 (52.67), 1 at 56.33
const HISTORICAL_SPECS: HistoricalSpec[] = [
  {
    index: 1,
    title: "GATE CS Full Mock #01",
    sourceLabel: "GATE CS Mock Series A",
    daysAgo: 46,
    targetTotalThirds: 129, // 43.00
    targetGaThirds: 36, // 12.00 / 15
    targetWeakNegativeThirds: -9, // -3.00
    maxStrongWrongCount: 2,
    durationMin: 171,
  },
  {
    index: 2,
    title: "GATE CS Full Mock #02",
    sourceLabel: "GATE CS Mock Series A",
    daysAgo: 43,
    targetTotalThirds: 112, // 37.33
    targetGaThirds: 34, // 11.33 / 15
    targetWeakNegativeThirds: -11, // -3.67
    maxStrongWrongCount: 3,
    durationMin: 164,
  },
  {
    index: 3,
    title: "GATE CS Full Mock #03",
    sourceLabel: "GATE CS Mock Series A",
    daysAgo: 40,
    targetTotalThirds: 146, // 48.67
    targetGaThirds: 38, // 12.67 / 15
    targetWeakNegativeThirds: -5, // -1.67
    maxStrongWrongCount: 2,
    durationMin: 176,
  },
  {
    index: 4,
    title: "GATE CS Full Mock #04",
    sourceLabel: "GATE CS Mock Series A",
    daysAgo: 37,
    targetTotalThirds: 124, // 41.33
    targetGaThirds: 34, // 11.33 / 15
    targetWeakNegativeThirds: -8, // -2.67
    maxStrongWrongCount: 2,
    durationMin: 168,
  },
  {
    index: 5,
    title: "GATE CS Full Mock #05",
    sourceLabel: "GATE CS Mock Series A",
    daysAgo: 34,
    targetTotalThirds: 101, // 33.67
    targetGaThirds: 33, // 11.00 / 15
    targetWeakNegativeThirds: -12, // -4.00
    maxStrongWrongCount: 3,
    durationMin: 159,
  },
  {
    index: 6,
    title: "GATE CS Full Mock #06",
    sourceLabel: "GATE CS Mock Series B",
    daysAgo: 30,
    targetTotalThirds: 132, // 44.00
    targetGaThirds: 35, // 11.67 / 15
    targetWeakNegativeThirds: -7, // -2.33
    maxStrongWrongCount: 2,
    durationMin: 173,
  },
  {
    index: 7,
    title: "GATE CS Full Mock #07",
    sourceLabel: "GATE CS Mock Series B",
    daysAgo: 27,
    targetTotalThirds: 148, // 49.33
    targetGaThirds: 39, // 13.00 / 15
    targetWeakNegativeThirds: -5, // -1.67
    maxStrongWrongCount: 2,
    durationMin: 178,
  },
  {
    index: 8,
    title: "GATE CS Full Mock #08",
    sourceLabel: "GATE CS Mock Series B",
    daysAgo: 24,
    targetTotalThirds: 119, // 39.67
    targetGaThirds: 34, // 11.33 / 15
    targetWeakNegativeThirds: -10, // -3.33
    maxStrongWrongCount: 2,
    durationMin: 166,
  },
  {
    index: 9,
    title: "GATE CS Full Mock #09",
    sourceLabel: "GATE CS Mock Series B",
    daysAgo: 21,
    targetTotalThirds: 139, // 46.33
    targetGaThirds: 37, // 12.33 / 15
    targetWeakNegativeThirds: -6, // -2.00
    maxStrongWrongCount: 2,
    durationMin: 174,
  },
  {
    index: 10,
    title: "GATE CS Full Mock #10",
    sourceLabel: "GATE CS Mock Series B",
    daysAgo: 18,
    targetTotalThirds: 158, // 52.67
    targetGaThirds: 39, // 13.00 / 15
    targetWeakNegativeThirds: -4, // -1.33
    maxStrongWrongCount: 1,
    durationMin: 180,
  },
  {
    index: 11,
    title: "GATE CS Full Mock #11",
    sourceLabel: "GATE CS Mock Series C",
    daysAgo: 15,
    targetTotalThirds: 122, // 40.67
    targetGaThirds: 35, // 11.67 / 15
    targetWeakNegativeThirds: -9, // -3.00
    maxStrongWrongCount: 2,
    durationMin: 170,
  },
  {
    index: 12,
    title: "GATE CS Full Mock #12",
    sourceLabel: "GATE CS Mock Series C",
    daysAgo: 12,
    targetTotalThirds: 136, // 45.33
    targetGaThirds: 36, // 12.00 / 15
    targetWeakNegativeThirds: -7, // -2.33
    maxStrongWrongCount: 2,
    durationMin: 175,
  },
  {
    index: 13,
    title: "GATE CS Full Mock #13",
    sourceLabel: "GATE CS Mock Series C",
    daysAgo: 9,
    targetTotalThirds: 169, // 56.33
    targetGaThirds: 39, // 13.00 / 15
    targetWeakNegativeThirds: -3, // -1.00
    maxStrongWrongCount: 1,
    durationMin: 180,
  },
  {
    index: 14,
    title: "GATE CS Full Mock #14",
    sourceLabel: "GATE CS Mock Series C",
    daysAgo: 6,
    targetTotalThirds: 128, // 42.67
    targetGaThirds: 35, // 11.67 / 15
    targetWeakNegativeThirds: -8, // -2.67
    maxStrongWrongCount: 2,
    durationMin: 172,
  },
  {
    index: 15,
    title: "GATE CS Full Mock #15",
    sourceLabel: "GATE CS Mock Series C",
    daysAgo: 3,
    targetTotalThirds: 143, // 47.67
    targetGaThirds: 38, // 12.67 / 15
    targetWeakNegativeThirds: -6, // -2.00
    maxStrongWrongCount: 2,
    durationMin: 177,
  },
];

const WEAK_SUBJECTS = new Set<SubjectCode>(["EM", "CN", "COA", "DMS"]);

function pickWrongAnswer(q: Question, rng: () => number): string | string[] {
  if (q.type === "MCQ") {
    const keys: ("A" | "B" | "C" | "D")[] = ["A", "B", "C", "D"];
    const wrongKeys = keys.filter((k) => k !== String(q.correctAnswer));
    return wrongKeys[Math.floor(rng() * wrongKeys.length)];
  }
  if (q.type === "MSQ") {
    const corr = Array.isArray(q.correctAnswer) ? q.correctAnswer : [String(q.correctAnswer)];
    const candidate = corr.includes("C") ? ["C"] : ["A"];
    return candidate.join("") === corr.join("") ? ["D"] : candidate;
  }
  const num = Number(q.correctAnswer);
  if (Number.isFinite(num)) {
    return String(num + 3);
  }
  return "0";
}

function solveSectionThirds(
  questions: Question[],
  targetThirds: number,
  maxWrong: number,
  rng: () => number
): Map<string, "correct" | "wrong" | "unattempted"> {
  // Shuffle order slightly so skipped/correct questions distribute realistically across subjects
  const shuffled = [...questions].sort(() => rng() - 0.5);

  // Try 0..maxWrong wrong MCQs/NATs, then match remaining exact thirds with correct answers
  // Possible thirds per question: correct = +3*marks, wrong MCQ = -marks, wrong NAT/MSQ = 0, unattempted = 0
  for (let wrongCount = 0; wrongCount <= maxWrong; wrongCount++) {
    // Pick up to wrongCount MCQs first (or try different subsets)
    const mcqs = shuffled.filter((q) => q.type === "MCQ");
    for (let attempt = 0; attempt < 25; attempt++) {
      const chosenWrong = new Set<string>();
      const wrongPool = [...mcqs].sort(() => rng() - 0.5).slice(0, wrongCount);
      let curThirds = 0;
      for (const wq of wrongPool) {
        chosenWrong.add(wq.id);
        curThirds -= wq.marks; // -1/3 => -1 third, -2/3 => -2 thirds
      }

      const needed = targetThirds - curThirds;
      if (needed < 0 || needed % 3 !== 0) continue;

      const neededMarks = needed / 3;
      const available = shuffled.filter((q) => !chosenWrong.has(q.id));

      // DP subset sum to hit exact neededMarks using available questions
      const dp = new Map<number, string[]>();
      dp.set(0, []);
      for (const q of available) {
        const entries = Array.from(dp.entries());
        for (const [sum, ids] of entries) {
          const next = sum + q.marks;
          if (next <= neededMarks && !dp.has(next)) {
            dp.set(next, [...ids, q.id]);
          }
        }
        if (dp.has(neededMarks)) break;
      }

      const sol = dp.get(neededMarks);
      if (sol) {
        const correctSet = new Set(sol);
        const result = new Map<string, "correct" | "wrong" | "unattempted">();
        for (const q of questions) {
          if (chosenWrong.has(q.id)) result.set(q.id, "wrong");
          else if (correctSet.has(q.id)) result.set(q.id, "correct");
          else result.set(q.id, "unattempted");
        }
        return result;
      }
    }
  }

  throw new Error(`Could not solve exact targetThirds=${targetThirds} for section`);
}

function synthesizeHistoricalAttempt(test: MockTest, spec: HistoricalSpec): TestAttempt {
  const rng = createRng(spec.index * 7919 + 42);
  const responses: Record<string, UserQuestionResponse> = {};

  const gaQuestions = test.questions.filter((q) => q.subject === "GA");
  const weakQuestions = test.questions.filter((q) => WEAK_SUBJECTS.has(q.subject));
  const strongQuestions = test.questions.filter(
    (q) => q.subject !== "GA" && !WEAK_SUBJECTS.has(q.subject)
  );

  // 1. GA: hit exact targetGaThirds (11..13 marks out of 15)
  const gaOutcomes = solveSectionThirds(gaQuestions, spec.targetGaThirds, 3, rng);

  // 2. Weak group (EM, CN, COA, DMS): ALL wrong or unattempted, hitting targetWeakNegativeThirds (or closest achievable)
  const weakMcqs = [...weakQuestions.filter((q) => q.type === "MCQ")].sort(() => rng() - 0.5);
  const dpWeak = new Map<number, string[]>();
  dpWeak.set(0, []);
  const targetNeg = Math.abs(spec.targetWeakNegativeThirds);
  for (const q of weakMcqs) {
    const entries = Array.from(dpWeak.entries());
    for (const [sum, ids] of entries) {
      const next = sum + q.marks;
      if (next <= targetNeg && !dpWeak.has(next)) {
        dpWeak.set(next, [...ids, q.id]);
      }
    }
    if (dpWeak.has(targetNeg)) break;
  }
  let chosenNeg = targetNeg;
  while (chosenNeg > 0 && !dpWeak.has(chosenNeg)) {
    chosenNeg -= 1;
  }
  const weakWrongMcqIds = new Set(dpWeak.get(chosenNeg) ?? []);
  const actualWeakThirds = -chosenNeg;
  // Also mark 2-3 NAT/MSQs wrong (0 negative mark) so both wrong & not answered appear realistically
  const weakNats = weakQuestions.filter((q) => q.type !== "MCQ").slice(0, 3);
  const weakWrongNatIds = new Set(weakNats.map((q) => q.id));

  // 3. Strong group (DSA, DLD, OS, DBMS, TOC, CD): minimal mistakes, exact remaining score
  const targetStrongThirds =
    spec.targetTotalThirds - spec.targetGaThirds - actualWeakThirds;
  const strongOutcomes = solveSectionThirds(
    strongQuestions,
    targetStrongThirds,
    spec.maxStrongWrongCount + 2,
    rng
  );

  for (const q of test.questions) {
    let outcome: "correct" | "wrong" | "unattempted" = "unattempted";
    if (q.subject === "GA") {
      outcome = gaOutcomes.get(q.id) ?? "unattempted";
    } else if (WEAK_SUBJECTS.has(q.subject)) {
      outcome =
        weakWrongMcqIds.has(q.id) || weakWrongNatIds.has(q.id) ? "wrong" : "unattempted";
    } else {
      outcome = strongOutcomes.get(q.id) ?? "unattempted";
    }

    if (outcome === "correct") {
      responses[q.id] = {
        answer: q.correctAnswer,
        status: "answered",
        timeSpentSec: 65 + Math.floor(rng() * 110),
      };
    } else if (outcome === "wrong") {
      responses[q.id] = {
        answer: pickWrongAnswer(q, rng),
        status: "answered",
        timeSpentSec: 55 + Math.floor(rng() * 130),
      };
    } else {
      responses[q.id] = {
        answer: null,
        status: rng() > 0.4 ? "not_answered" : "not_visited",
        timeSpentSec: rng() > 0.4 ? 15 + Math.floor(rng() * 35) : 0,
      };
    }
  }

  const submittedDate = new Date(Date.now() - spec.daysAgo * 86400 * 1000);
  const startedDate = new Date(submittedDate.getTime() - spec.durationMin * 60 * 1000);
  const summary = evaluateAttempt(test.questions, responses);

  return {
    id: `attempt-imported-${spec.index}`,
    testId: test.id,
    testTitle: test.title,
    kind: "full",
    subject: "ALL",
    origin: "imported",
    sourceLabel: spec.sourceLabel,
    startedAt: startedDate.toISOString(),
    submittedAt: submittedDate.toISOString(),
    timeSpentSeconds: spec.durationMin * 60,
    responses,
    summary,
  };
}

export function createSeedDatabase(): PortalDatabase {
  const tests: MockTest[] = [];
  const attempts: TestAttempt[] = [];

  // 12 Imported Historical Full-Length Mocks
  for (const spec of HISTORICAL_SPECS) {
    const testId = `full-mock-${String(spec.index).padStart(2, "0")}`;
    const createdDate = new Date(Date.now() - spec.daysAgo * 86400 * 1000).toISOString();
    const test = buildFullLengthTest({
      id: testId,
      title: spec.title,
      subtitle: "65 Questions · 100 Marks · 180 Mins · Practice Paper",
      source: "imported",
      sourceLabel: spec.sourceLabel,
      seed: 10000 + spec.index * 137,
      createdAt: createdDate,
    });
    tests.push(test);
    attempts.push(synthesizeHistoricalAttempt(test, spec));
  }

  // 3 Fresh Unattempted Full-Length Mocks for the user to take next
  for (let i = 16; i <= 18; i++) {
    const testId = `full-mock-${i}`;
    tests.push(
      buildFullLengthTest({
        id: testId,
        title: `GATE CS Full Mock #${i}`,
        subtitle: "65 Questions · 100 Marks · 180 Mins · Full GATE Syllabus",
        source: "parametric",
        sourceLabel: "Generated Practice",
        seed: 20000 + i * 211,
        createdAt: new Date().toISOString(),
      })
    );
  }

  // 11 Subject-Wise Mock Tests (including EM, CN, COA, DMS for targeted improvement + DSA, DLD, OS, DBMS, TOC, CD, GA)
  const subjectList: SubjectCode[] = [
    "EM",
    "CN",
    "COA",
    "DMS",
    "GA",
    "DSA",
    "DLD",
    "OS",
    "DBMS",
    "TOC",
    "CD",
  ];
  subjectList.forEach((subj, idx) => {
    tests.push(
      buildSubjectTest({
        id: `subj-mock-${subj.toLowerCase()}`,
        subject: subj,
        questionCount: 15,
        source: "parametric",
        sourceLabel: "Subject Mastery Series",
        seed: 30000 + (idx + 1) * 193,
        createdAt: new Date().toISOString(),
      })
    );

    // Additional generated topic practice for each subject.
    if (subj === "GA") {
      tests.push(
        buildAptitudeDiagnosticTest({
          id: "topic-mock-ga",
          seed: 45000 + (idx + 1) * 317,
          createdAt: new Date().toISOString(),
        })
      );
    } else {
      tests.push(
        buildSubjectTest({
          id: `topic-mock-${subj.toLowerCase()}`,
          title: `${SUBJECT_META[subj].short} — Topic Practice`,
          subtitle: `12 Questions · ${SUBJECT_META[subj].name}`,
          subject: subj,
          questionCount: 12,
          source: "parametric",
          category: "subject",
          sourceLabel: "Topic Practice",
          seed: 45000 + (idx + 1) * 317,
          createdAt: new Date().toISOString(),
        })
      );
    }
  });

  return { user: null, tests, attempts, mistakes: [], ranksByTestId: {} };
}
