import type {
  AttemptSummary,
  Question,
  QuestionEvaluation,
  SubjectBreakdown,
  SubjectCode,
  UserQuestionResponse,
} from "./types";

export const SUBJECT_META: Record<
  SubjectCode,
  { name: string; short: string; group: "aptitude" | "weak_target" | "core_strong"; gateWeight: number }
> = {
  GA: { name: "General Aptitude", short: "Aptitude", group: "aptitude", gateWeight: 15 },
  EM: { name: "Engineering Mathematics", short: "Engg Maths", group: "weak_target", gateWeight: 7 },
  DMS: { name: "Discrete Mathematics", short: "DMS", group: "weak_target", gateWeight: 8 },
  CN: { name: "Computer Networks", short: "CN", group: "weak_target", gateWeight: 8 },
  COA: { name: "Computer Organization & Architecture", short: "COA", group: "weak_target", gateWeight: 9 },
  DSA: { name: "Programming & Data Structures / Algorithms", short: "C & DSA", group: "core_strong", gateWeight: 16 },
  DLD: { name: "Digital Logic Design", short: "DLD", group: "core_strong", gateWeight: 6 },
  OS: { name: "Operating Systems", short: "OS", group: "core_strong", gateWeight: 9 },
  DBMS: { name: "Database Management Systems", short: "DBMS", group: "core_strong", gateWeight: 8 },
  TOC: { name: "Theory of Computation", short: "TOC", group: "core_strong", gateWeight: 8 },
  CD: { name: "Compiler Design", short: "Compiler", group: "core_strong", gateWeight: 6 },
};

export const SUBJECT_ORDER: SubjectCode[] = [
  "GA",
  "DSA",
  "DLD",
  "OS",
  "DBMS",
  "TOC",
  "CD",
  "EM",
  "DMS",
  "COA",
  "CN",
];

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function formatMarks(n: number): string {
  const r = round2(n);
  return Number.isInteger(r) ? r.toFixed(0) : r.toFixed(2);
}

export function isResponseAnswered(ans: string | string[] | null | undefined): boolean {
  if (ans === null || ans === undefined) return false;
  if (Array.isArray(ans)) return ans.length > 0;
  return String(ans).trim().length > 0;
}

export function isAnswerCorrect(question: Question, userAnswer: string | string[] | null | undefined): boolean {
  if (!isResponseAnswered(userAnswer)) return false;

  if (question.type === "MCQ") {
    return String(userAnswer).trim().toUpperCase() === String(question.correctAnswer).trim().toUpperCase();
  }

  if (question.type === "MSQ") {
    const expected = (Array.isArray(question.correctAnswer)
      ? question.correctAnswer
      : [question.correctAnswer]
    )
      .map((s) => s.trim().toUpperCase())
      .sort();
    const actual = (Array.isArray(userAnswer) ? userAnswer : [String(userAnswer)])
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean)
      .sort();
    if (expected.length !== actual.length) return false;
    return expected.every((val, i) => val === actual[i]);
  }

  // NAT
  const expectedStr = String(question.correctAnswer).trim();
  const actualStr = String(userAnswer).trim();
  const expNum = Number(expectedStr);
  const actNum = Number(actualStr);
  if (!Number.isFinite(expNum) || !Number.isFinite(actualStr === "" ? NaN : actNum)) {
    return expectedStr === actualStr;
  }
  const tol = question.natTolerance ?? (Number.isInteger(expNum) ? 0.001 : 0.02);
  return Math.abs(expNum - actNum) <= tol + 1e-9;
}

export function evaluateQuestion(
  question: Question,
  response?: UserQuestionResponse
): QuestionEvaluation {
  if (question.isWorkedExample) {
    return {
      questionId: question.id,
      qNo: question.qNo,
      subject: question.subject,
      type: question.type,
      maxMarks: 0,
      userAnswer: response?.answer ?? null,
      correctAnswer: question.correctAnswer,
      outcome: "unattempted",
      marksAwarded: 0,
    };
  }
  const userAnswer = response?.answer ?? null;
  if (!isResponseAnswered(userAnswer)) {
    return {
      questionId: question.id,
      qNo: question.qNo,
      subject: question.subject,
      type: question.type,
      maxMarks: question.marks,
      userAnswer: null,
      correctAnswer: question.correctAnswer,
      outcome: "unattempted",
      marksAwarded: 0,
    };
  }

  const correct = isAnswerCorrect(question, userAnswer);
  if (correct) {
    return {
      questionId: question.id,
      qNo: question.qNo,
      subject: question.subject,
      type: question.type,
      maxMarks: question.marks,
      userAnswer,
      correctAnswer: question.correctAnswer,
      outcome: "correct",
      marksAwarded: question.marks,
    };
  }

  const penalty = question.type === "MCQ" ? question.negativeMarks : 0;
  return {
    questionId: question.id,
    qNo: question.qNo,
    subject: question.subject,
    type: question.type,
    maxMarks: question.marks,
    userAnswer,
    correctAnswer: question.correctAnswer,
    outcome: "wrong",
    marksAwarded: penalty > 0 ? -penalty : 0,
  };
}

export function evaluateAttempt(
  questions: Question[],
  responses: Record<string, UserQuestionResponse>
): AttemptSummary {
  const questionResults: QuestionEvaluation[] = [];
  const bySubject = new Map<SubjectCode, SubjectBreakdown>();

  for (const q of questions) {
    const evalItem = evaluateQuestion(q, responses[q.id]);
    questionResults.push(evalItem);

    let sb = bySubject.get(q.subject);
    if (!sb) {
      sb = {
        subject: q.subject,
        subjectName: SUBJECT_META[q.subject].name,
        totalQuestions: 0,
        attempted: 0,
        correct: 0,
        wrong: 0,
        unattempted: 0,
        maxMarks: 0,
        obtainedMarks: 0,
        accuracy: 0,
      };
      bySubject.set(q.subject, sb);
    }

    if (q.isWorkedExample) continue;
    sb.totalQuestions += 1;
    sb.maxMarks += q.marks;
    sb.obtainedMarks += evalItem.marksAwarded;
    if (evalItem.outcome === "correct") {
      sb.attempted += 1;
      sb.correct += 1;
    } else if (evalItem.outcome === "wrong") {
      sb.attempted += 1;
      sb.wrong += 1;
    } else {
      sb.unattempted += 1;
    }
  }

  let attempted = 0;
  let correct = 0;
  let wrong = 0;
  let unattempted = 0;
  let totalMarks = 0;
  let obtainedMarks = 0;
  let aptitudeMarks = 0;
  let aptitudeMaxMarks = 0;
  let technicalMarks = 0;
  let technicalMaxMarks = 0;

  const subjectBreakdown: SubjectBreakdown[] = [];
  for (const code of SUBJECT_ORDER) {
    const sb = bySubject.get(code);
    if (!sb) continue;
    const rawObtained = sb.obtainedMarks;
    sb.obtainedMarks = round2(rawObtained);
    sb.accuracy = sb.attempted > 0 ? round2((sb.correct / sb.attempted) * 100) : 0;
    subjectBreakdown.push(sb);

    attempted += sb.attempted;
    correct += sb.correct;
    wrong += sb.wrong;
    unattempted += sb.unattempted;
    totalMarks += sb.maxMarks;
    obtainedMarks += rawObtained;

    if (code === "GA") {
      aptitudeMarks += rawObtained;
      aptitudeMaxMarks += sb.maxMarks;
    } else {
      technicalMarks += rawObtained;
      technicalMaxMarks += sb.maxMarks;
    }
  }

  return {
    totalQuestions: attempted + unattempted,
    attempted,
    correct,
    wrong,
    unattempted,
    totalMarks,
    obtainedMarks: round2(obtainedMarks),
    accuracy: attempted > 0 ? round2((correct / attempted) * 100) : 0,
    aptitudeMarks: round2(aptitudeMarks),
    aptitudeMaxMarks,
    technicalMarks: round2(technicalMarks),
    technicalMaxMarks,
    subjectBreakdown,
    questionResults,
  };
}
