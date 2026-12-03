import { createSeedDatabase } from "../shared/seedData";
import { SUBJECT_META } from "../shared/scoring";

const db = createSeedDatabase();
console.log(`Total tests seeded: ${db.tests.length}`);
console.log(`Total imported attempts: ${db.attempts.length}`);

let allOk = true;
for (const attempt of db.attempts) {
  const s = attempt.summary;
  const weakSubjects = s.subjectBreakdown.filter((b) =>
    ["EM", "CN", "COA", "DMS"].includes(b.subject)
  );
  const weakCorrect = weakSubjects.reduce((acc, b) => acc + b.correct, 0);
  const weakWrong = weakSubjects.reduce((acc, b) => acc + b.wrong, 0);
  const weakUnatt = weakSubjects.reduce((acc, b) => acc + b.unattempted, 0);

  const strongSubjects = s.subjectBreakdown.filter(
    (b) => !["GA", "EM", "CN", "COA", "DMS"].includes(b.subject)
  );
  const strongWrong = strongSubjects.reduce((acc, b) => acc + b.wrong, 0);
  const strongCorrect = strongSubjects.reduce((acc, b) => acc + b.correct, 0);

  if (weakCorrect !== 0) allOk = false;
  if (s.aptitudeMarks < 11 || s.aptitudeMarks > 13) allOk = false;

  console.log(
    `${attempt.testTitle.padEnd(36)} | Score: ${s.obtainedMarks.toFixed(2).padStart(6)} / ${s.totalMarks} | GA: ${s.aptitudeMarks.toFixed(2).padStart(5)}/15 | Weak(EM/CN/COA/DMS) C/W/U: ${weakCorrect}/${weakWrong}/${weakUnatt} | Strong C/W: ${strongCorrect}/${strongWrong}`
  );
}

const fullReady = db.tests.filter((t) => t.kind === "full" && t.source !== "imported").length;
const subjReady = db.tests.filter((t) => t.kind === "subject").length;
console.log(`Fresh full-length mocks ready: ${fullReady}`);
console.log(`Subject-wise mocks ready: ${subjReady}`);
console.log(`Verification passed: ${allOk}`);
if (!allOk) process.exit(1);
