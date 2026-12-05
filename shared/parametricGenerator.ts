import type { Question, QuestionTemplate, SubjectCode } from "./types";

export function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randInt(rng: () => number, min: number, max: number): number {
  return Math.floor(rng() * (max - min + 1)) + min;
}

function pick<T>(rng: () => number, arr: T[]): T {
  return arr[Math.floor(rng() * arr.length)];
}

function unitLabel(val: number, singular: string, plural: string): string {
  return val === 1 ? `${val} ${singular}` : `${val} ${plural}`;
}

function makeMcqOptions(
  rng: () => number,
  correctText: string,
  distractors: string[]
): { options: { key: "A" | "B" | "C" | "D"; text: string }[]; correctAnswer: "A" | "B" | "C" | "D" } {
  const unique = Array.from(new Set([correctText, ...distractors])).slice(0, 4);
  while (unique.length < 4) {
    unique.push(`${correctText} (alt ${unique.length})`);
  }
  for (let i = unique.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [unique[i], unique[j]] = [unique[j], unique[i]];
  }
  const keys: ("A" | "B" | "C" | "D")[] = ["A", "B", "C", "D"];
  const options = keys.map((key, idx) => ({ key, text: unique[idx] }));
  const correctKey = keys[unique.indexOf(correctText)];
  return { options, correctAnswer: correctKey };
}

function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b);
}

export function generateParametricQuestion(
  subject: SubjectCode,
  marks: 1 | 2,
  seed: number,
  uid: string,
  variantSlot?: number
): QuestionTemplate {
  const rng = createRng(seed);
  const slotMod = (n: number) =>
    variantSlot !== undefined ? variantSlot % n : randInt(rng, 0, n - 1);

  switch (subject) {
    case "GA": {
      if (marks === 1) {
        const v = slotMod(4);
        if (v === 0) {
          const pairs = [
            [12, 24],
            [10, 15],
            [15, 30],
            [20, 30],
            [12, 36],
          ];
          const [hA, hB] = pick(rng, pairs);
          const lcm = (hA * hB) / gcd(hA, hB);
          const together = lcm / (lcm / hA + lcm / hB);
          const { options, correctAnswer } = makeMcqOptions(
            rng,
            unitLabel(together, "hour", "hours"),
            [
              unitLabel(together + 2, "hour", "hours"),
              unitLabel(Math.max(2, together - 1), "hour", "hours"),
              unitLabel(Math.round((hA + hB) / 2), "hour", "hours"),
            ]
          );
          return {
            id: uid,
            familyId: "ga-param-time-work",
            revision: 2,
            subject: "GA",
            subtopic: "Time & Work",
            topic: "Combined Work Rate",
            type: "MCQ",
            marks: 1,
            difficulty: "Easy",
            prompt: `Pipe A can fill a reservoir in ${unitLabel(hA, "hour", "hours")} and Pipe B can fill it in ${unitLabel(hB, "hour", "hours")}. Opened together, how long do they take to fill the reservoir?`,
            options,
            correctAnswer,
            explanation: `Combined rate = 1/${hA} + 1/${hB} = 1/${together} per hour ⇒ ${unitLabel(together, "hour", "hours")}.`,
          };
        }
        if (v === 1) {
          const mod = pick(rng, [5, 7, 9, 11]);
          const p = randInt(rng, 2, 9);
          const r1 = randInt(rng, 1, mod - 1);
          const ansRem = (r1 * r1 + p) % mod;
          return {
            id: uid,
            familyId: "ga-param-modular-rem",
            revision: 2,
            subject: "GA",
            subtopic: "Number Systems",
            topic: "Modular Arithmetic Remainder",
            type: "NAT",
            marks: 1,
            difficulty: "Easy",
            prompt: `When a positive integer n is divided by ${mod}, the remainder is ${r1}. What is the remainder when (n² + ${p}) is divided by ${mod}?`,
            correctAnswer: String(ansRem),
            explanation: `n ≡ ${r1} (mod ${mod}) ⇒ n² + ${p} ≡ ${r1 * r1 + p} ≡ ${ansRem} (mod ${mod}).`,
          };
        }
        if (v === 2) {
          const inc = pick(rng, [10, 20, 25, 30, 40]);
          const dec = pick(rng, [10, 20, 25]);
          const net = inc - dec - (inc * dec) / 100;
          const sign = net >= 0 ? "increase" : "decrease";
          const absNet = Math.abs(net);
          const { options, correctAnswer } = makeMcqOptions(rng, `${absNet}% ${sign}`, [
            `${inc - dec}% increase`,
            `${absNet + 5}% ${sign}`,
            `${absNet}% ${net >= 0 ? "decrease" : "increase"}`,
          ]);
          return {
            id: uid,
            familyId: "ga-param-successive-pct",
            revision: 2,
            subject: "GA",
            subtopic: "Percentages",
            topic: "Successive Percentage Change",
            type: "MCQ",
            marks: 1,
            difficulty: "Easy",
            prompt: `The price of a compute instance increases by ${inc}% and then decreases by ${dec}%. What is the net percentage change?`,
            options,
            correctAnswer,
            explanation: `Net % = ${inc} - ${dec} - (${inc}×${dec})/100 = ${net}% (${absNet}% ${sign}).`,
          };
        }
        const n1 = randInt(rng, 4, 8);
        const avg1 = randInt(rng, 22, 42);
        const newAvg = avg1 + randInt(rng, 2, 5);
        const addedVal = newAvg * (n1 + 1) - avg1 * n1;
        return {
          id: uid,
          familyId: "ga-param-added-score-avg",
          revision: 2,
          subject: "GA",
          subtopic: "Averages",
          topic: "Missing Value from Average",
          type: "NAT",
          marks: 1,
          difficulty: "Easy",
          prompt: `The mean score of ${n1} candidates is ${avg1}. Adding one more candidate raises the mean to ${newAvg}. What did the newly added candidate score?`,
          correctAnswer: String(addedVal),
          explanation: `New sum - old sum = ${n1 + 1}×${newAvg} - ${n1}×${avg1} = ${addedVal}.`,
        };
      } else {
        const v = slotMod(3);
        if (v === 0) {
          const speedA = pick(rng, [40, 50, 60]);
          const speedB = pick(rng, [30, 45, 50]);
          const headH = 1;
          const meetAfterH = randInt(rng, 2, 4);
          const dist = speedA * headH + (speedA + speedB) * meetAfterH;
          const minsAfter = meetAfterH * 60;
          return {
            id: uid,
            familyId: "ga-param-delayed-motion",
            revision: 2,
            subject: "GA",
            subtopic: "Relative Motion",
            topic: "Delayed Departure Meeting Time",
            type: "NAT",
            marks: 2,
            difficulty: "Medium",
            prompt: `Two stations P and Q are ${dist} km apart. Train A departs P toward Q at ${speedA} km/h at 08:00. Train B departs Q toward P at ${speedB} km/h at 09:00. How many minutes after 09:00 do they meet?`,
            correctAnswer: String(minsAfter),
            explanation: `By 09:00, A travels ${speedA} km, leaving ${dist - speedA} km. Closing speed = ${speedA + speedB} km/h ⇒ ${(dist - speedA) / (speedA + speedB)} hours = ${minsAfter} minutes.`,
          };
        }
        if (v === 1) {
          const h = pick(rng, [2, 3, 4, 8, 9]);
          const m = pick(rng, [20, 30, 40, 50]);
          const raw = Math.abs(30 * h - 5.5 * m);
          const angle = Math.min(raw, 360 - raw);
          return {
            id: uid,
            familyId: "ga-param-clock-angle",
            revision: 2,
            subject: "GA",
            subtopic: "Clocks & Angles",
            topic: "Clock Hands Angle",
            type: "NAT",
            marks: 2,
            difficulty: "Medium",
            prompt: `What is the smaller angle (in degrees) between the hour and minute hands of an analog clock at ${h}:${m}?`,
            correctAnswer: String(angle),
            explanation: `θ = |30(${h}) - 5.5(${m})| = ${raw}°. Smaller angle = min(${raw}, ${360 - raw}) = ${angle}°.`,
          };
        }
        const total = pick(rng, [100, 120, 150, 200]);
        const pctA = pick(rng, [45, 50, 60]);
        const pctB = pick(rng, [35, 40, 50]);
        const bothPct = pick(rng, [15, 20]);
        const neither = total - Math.round((total * (pctA + pctB - bothPct)) / 100);
        return {
          id: uid,
          familyId: "ga-param-venn-neither",
          revision: 2,
          subject: "GA",
          subtopic: "Sets & Venn",
          topic: "Two-Set Inclusion-Exclusion",
          type: "NAT",
          marks: 2,
          difficulty: "Medium",
          prompt: `Out of ${total} developers, ${pctA}% use Linux, ${pctB}% use Docker, and ${bothPct}% use both. How many use NEITHER?`,
          correctAnswer: String(neither),
          explanation: `At least one = ${pctA} + ${pctB} - ${bothPct} = ${pctA + pctB - bothPct}%. Neither = ${100 - (pctA + pctB - bothPct)}% of ${total} = ${neither}.`,
        };
      }
    }

    case "EM": {
      if (marks === 1) {
        const v = slotMod(2);
        if (v === 0) {
          const a = randInt(rng, 2, 7);
          const b = randInt(rng, -5, 5);
          const c = randInt(rng, 1, 6);
          const d = randInt(rng, 2, 8);
          const trace = a + d;
          const { options, correctAnswer } = makeMcqOptions(rng, String(trace), [
            String(a * d - b * c),
            String(trace + 2),
            String(trace - 3),
          ]);
          return {
            id: uid,
            familyId: "em-param-trace-eigen",
            revision: 2,
            subject: "EM",
            subtopic: "Linear Algebra — Trace",
            topic: "Sum of Eigenvalues",
            type: "MCQ",
            marks: 1,
            difficulty: "Easy",
            prompt: `Consider the 2 × 2 matrix M = [[${a}, ${b}], [${c}, ${d}]]. What is the sum of the eigenvalues of M?`,
            options,
            correctAnswer,
            explanation: `Sum of eigenvalues = trace(M) = ${a} + ${d} = ${trace}.`,
          };
        }
        const cols = randInt(rng, 5, 8);
        const rank = randInt(rng, 2, cols - 1);
        return {
          id: uid,
          familyId: "em-param-rank-nullity",
          revision: 2,
          subject: "EM",
          subtopic: "Linear Algebra — Nullity",
          topic: "Rank-Nullity Dimension",
          type: "NAT",
          marks: 1,
          difficulty: "Easy",
          prompt: `A 4 × ${cols} real matrix has rank ${rank}. What is the dimension of its null space?`,
          correctAnswer: String(cols - rank),
          explanation: `nullity(A) = cols - rank = ${cols} - ${rank} = ${cols - rank}.`,
        };
      } else {
        const v = slotMod(2);
        if (v === 0) {
          const l1 = randInt(rng, 1, 4);
          const l2 = randInt(rng, 2, 5);
          const k = randInt(rng, 1, 4);
          const detVal = (l1 * l1 + k) * (l2 * l2 + k);
          return {
            id: uid,
            familyId: "em-param-matrix-poly-det",
            revision: 2,
            subject: "EM",
            subtopic: "Linear Algebra — Eigenvalues",
            topic: "Determinant of A² + kI",
            type: "NAT",
            marks: 2,
            difficulty: "Medium",
            prompt: `A 2 × 2 matrix A has eigenvalues ${l1} and ${l2}. What is det(A² + ${k}I)?`,
            correctAnswer: String(detVal),
            explanation: `Eigenvalues of A² + ${k}I are ${l1 * l1 + k} and ${l2 * l2 + k}; product = ${detVal}.`,
          };
        }
        // Calculus minimum of x^2 - 2ax + c
        const a = randInt(rng, 2, 6);
        const c = randInt(rng, 10, 30);
        const minVal = c - a * a;
        return {
          id: uid,
          familyId: "em-param-quad-min",
          revision: 2,
          subject: "EM",
          subtopic: "Calculus — Extrema",
          topic: "Function Minimum Value",
          type: "NAT",
          marks: 2,
          difficulty: "Easy",
          prompt: `What is the global minimum value of f(x) = x² - ${2 * a}x + ${c} over all real x?`,
          correctAnswer: String(minVal),
          explanation: `f'(x) = 2x - ${2 * a} = 0 ⇒ x = ${a}. f(${a}) = ${a * a} - ${2 * a * a} + ${c} = ${minVal}.`,
        };
      }
    }

    case "DMS": {
      if (marks === 1) {
        const v = slotMod(2);
        if (v === 0) {
          const n = randInt(rng, 4, 9);
          const edges = (n * (n - 1)) / 2;
          const { options, correctAnswer } = makeMcqOptions(rng, String(edges), [
            String(edges - n),
            String(n * n),
            String(edges + 2),
          ]);
          return {
            id: uid,
            familyId: "dms-param-complete-edges",
            revision: 2,
            subject: "DMS",
            subtopic: "Graph Theory — Complete Graphs",
            topic: "Edges in K_n",
            type: "MCQ",
            marks: 1,
            difficulty: "Easy",
            prompt: `How many edges are in the complete simple undirected graph K_${n}?`,
            options,
            correctAnswer,
            explanation: `|E(K_${n})| = ${n}(${n - 1})/2 = ${edges}.`,
          };
        }
        const n = randInt(rng, 3, 5);
        const symCount = 2 ** ((n * (n + 1)) / 2);
        return {
          id: uid,
          familyId: "dms-param-symmetric-rel",
          revision: 2,
          subject: "DMS",
          subtopic: "Relations — Counting",
          topic: "Symmetric Relations Count",
          type: "NAT",
          marks: 1,
          difficulty: "Medium",
          prompt: `How many symmetric binary relations exist on a set of ${n} elements?`,
          correctAnswer: String(symCount),
          explanation: `There are ${n} diagonal pairs and ${n}(${n}-1)/2 unordered off-diagonal pairs ⇒ 2^(${n}(${n}+1)/2) = 2^${(n * (n + 1)) / 2} = ${symCount}.`,
        };
      } else {
        const v = slotMod(2);
        if (v === 0) {
          const vCount = pick(rng, [8, 10, 12, 14]);
          const deg = pick(rng, [3, 4]);
          const e = (vCount * deg) / 2;
          const faces = 2 - vCount + e;
          return {
            id: uid,
            familyId: "dms-param-planar-faces",
            revision: 2,
            subject: "DMS",
            subtopic: "Graph Theory — Planarity",
            topic: "Euler's Planar Formula",
            type: "NAT",
            marks: 2,
            difficulty: "Medium",
            prompt: `A connected planar simple graph has ${vCount} vertices, each of degree ${deg}. How many faces does its planar embedding have?`,
            correctAnswer: String(faces),
            explanation: `E = (${vCount}×${deg})/2 = ${e}. F = 2 - V + E = 2 - ${vCount} + ${e} = ${faces}.`,
          };
        }
        const n = pick(rng, [6, 7, 8]);
        const nonAdj = ((n - 1) * (n - 2)) / 2; // C(n,2) - (n-1)
        return {
          id: uid,
          familyId: "dms-param-nonadjacent-ones",
          revision: 2,
          subject: "DMS",
          subtopic: "Combinatorics — Counting",
          topic: "Nonadjacent Binary Positions",
          type: "NAT",
          marks: 2,
          difficulty: "Medium",
          prompt: `How many length-${n} binary strings contain exactly two 1s such that no two 1s are adjacent?`,
          correctAnswer: String(nonAdj),
          explanation: `C(${n}, 2) - (${n} - 1) = ${(n * (n - 1)) / 2} - ${n - 1} = ${nonAdj}.`,
        };
      }
    }

    case "DLD": {
      if (marks === 1) {
        const v = slotMod(2);
        if (v === 0) {
          const mod = randInt(rng, 9, 60);
          const ff = Math.ceil(Math.log2(mod));
          return {
            id: uid,
            familyId: "dld-param-mod-counter",
            revision: 2,
            subject: "DLD",
            subtopic: "Sequential Circuits",
            topic: "Mod-N Counter Flip-Flops",
            type: "NAT",
            marks: 1,
            difficulty: "Easy",
            prompt: `What is the minimum number of flip-flops required for a synchronous Mod-${mod} counter?`,
            correctAnswer: String(ff),
            explanation: `2^${ff - 1} = ${2 ** (ff - 1)} < ${mod} ≤ 2^${ff} = ${2 ** ff} ⇒ ${ff} flip-flops.`,
          };
        }
        const vars = pick(rng, [3, 4]);
        const minterms = randInt(rng, 2, 2 ** vars - 2);
        const maxterms = 2 ** vars - minterms;
        return {
          id: uid,
          familyId: "dld-param-min-max-terms",
          revision: 2,
          subject: "DLD",
          subtopic: "Boolean Algebra",
          topic: "Minterm-Maxterm Complement",
          type: "NAT",
          marks: 1,
          difficulty: "Easy",
          prompt: `A ${vars}-variable Boolean function has ${minterms} minterms in its canonical SOP form. How many maxterms appear in its canonical POS form?`,
          correctAnswer: String(maxterms),
          explanation: `Total rows = 2^${vars} = ${2 ** vars}. Maxterms = ${2 ** vars} - ${minterms} = ${maxterms}.`,
        };
      } else {
        const a = randInt(rng, 12, 48);
        const hexVal = (256 - a).toString(16).toUpperCase().padStart(2, "0");
        const { options, correctAnswer } = makeMcqOptions(rng, `-${a}`, [
          `${256 - a}`,
          `-${a + 1}`,
          `-${a - 2}`,
        ]);
        return {
          id: uid,
          familyId: "dld-param-twos-comp-hex",
          revision: 2,
          subject: "DLD",
          subtopic: "Number Representation",
          topic: "8-Bit 2's Complement Hex",
          type: "MCQ",
          marks: 2,
          difficulty: "Medium",
          prompt: `An 8-bit register stores the 2's-complement signed integer 0x${hexVal}. What is its decimal value?`,
          options,
          correctAnswer,
          explanation: `0x${hexVal} = ${256 - a} unsigned ⇒ ${256 - a} - 256 = -${a}.`,
        };
      }
    }

    case "COA": {
      if (marks === 1) {
        const hitRate = pick(rng, [80, 85, 90, 95]);
        const cacheTime = pick(rng, [2, 4, 5]);
        const memTime = pick(rng, [40, 50, 60, 100]);
        const emat = +((hitRate / 100) * cacheTime + (1 - hitRate / 100) * (cacheTime + memTime)).toFixed(2);
        return {
          id: uid,
          familyId: "coa-param-emat",
          revision: 2,
          subject: "COA",
          subtopic: "Cache Memory — EMAT",
          topic: "Effective Memory Access Time",
          type: "NAT",
          marks: 1,
          difficulty: "Easy",
          prompt: `A cache has hit rate ${hitRate}%, cache access time ${cacheTime} ns, and sequential main-memory access time ${memTime} ns on a miss. What is the EMAT in ns?`,
          correctAnswer: String(emat),
          natTolerance: 0.05,
          explanation: `EMAT = ${hitRate / 100}×${cacheTime} + ${(1 - hitRate / 100).toFixed(2)}×(${cacheTime}+${memTime}) = ${emat} ns.`,
        };
      } else {
        const v = slotMod(2);
        if (v === 0) {
          const addrBits = pick(rng, [32, 36]);
          const cacheKB = pick(rng, [32, 64, 128]);
          const ways = pick(rng, [2, 4, 8]);
          const blockB = pick(rng, [32, 64]);
          const offsetBits = Math.log2(blockB);
          const sets = (cacheKB * 1024) / (blockB * ways);
          const indexBits = Math.log2(sets);
          const tagBits = addrBits - indexBits - offsetBits;
          return {
            id: uid,
            familyId: "coa-param-cache-tag",
            revision: 2,
            subject: "COA",
            subtopic: "Cache Organization",
            topic: "Set-Associative Tag Bits",
            type: "NAT",
            marks: 2,
            difficulty: "Medium",
            prompt: `A ${cacheKB} KB ${ways}-way set-associative cache uses ${blockB}-byte blocks and ${addrBits}-bit physical addresses. How many bits are in the TAG field?`,
            correctAnswer: String(tagBits),
            explanation: `Offset=${offsetBits}, Sets=${sets} ⇒ Index=${indexBits}, Tag=${addrBits}-${indexBits}-${offsetBits}=${tagBits}.`,
          };
        }
        const rpm = pick(rng, [6000, 7200, 12000]);
        const avgRotMs = +((0.5 * 60 * 1000) / rpm).toFixed(2);
        return {
          id: uid,
          familyId: "coa-param-disk-latency",
          revision: 2,
          subject: "COA",
          subtopic: "Storage & I/O",
          topic: "Average Rotational Latency",
          type: "NAT",
          marks: 2,
          difficulty: "Easy",
          prompt: `A magnetic disk rotates at ${rpm} RPM. What is its average rotational latency in milliseconds?`,
          correctAnswer: String(avgRotMs),
          natTolerance: 0.05,
          explanation: `1 revolution = 60,000 / ${rpm} ms. Average latency = half revolution = ${avgRotMs} ms.`,
        };
      }
    }

    case "DSA": {
      if (marks === 1) {
        const v = slotMod(2);
        if (v === 0) {
          const x = randInt(rng, 2, 6);
          const y = randInt(rng, 3, 7);
          const arr = [x, x + 3, x + 7, x + 12, x + 18];
          const idx = randInt(rng, 1, 3);
          const ans = arr[idx] + y;
          return {
            id: uid,
            familyId: "dsa-param-c-ptr-add",
            revision: 2,
            subject: "DSA",
            subtopic: "C — Pointers",
            coverageTag: "C Programming",
            topic: "C Pointer Dereference",
            type: "NAT",
            marks: 1,
            difficulty: "Easy",
            prompt: `What integer does the following C snippet print?`,
            codeSnippet: `int arr[] = {${arr.join(", ")}};\nint *p = arr + ${idx};\nprintf("%d", *p + ${y});`,
            correctAnswer: String(ans),
            explanation: `*p = arr[${idx}] = ${arr[idx]}, so *p + ${y} = ${ans}.`,
          };
        }
        const leaves = randInt(rng, 12, 35);
        return {
          id: uid,
          familyId: "dsa-param-full-bt",
          revision: 2,
          subject: "DSA",
          subtopic: "Trees — Binary Trees",
          coverageTag: "Data Structures",
          topic: "Full Binary Tree Total Nodes",
          type: "NAT",
          marks: 1,
          difficulty: "Easy",
          prompt: `In a full (strict) binary tree where every internal node has 2 children, there are ${leaves} leaf nodes. How many total nodes are in the tree?`,
          correctAnswer: String(2 * leaves - 1),
          explanation: `Internal nodes = L - 1 = ${leaves - 1}. Total nodes = 2L - 1 = ${2 * leaves - 1}.`,
        };
      } else {
        const v = slotMod(3);
        if (v === 0) {
          const a = pick(rng, [2, 4, 8]);
          const k = Math.log2(a);
          const correct = k === 1 ? "Θ(n log n)" : k === 2 ? "Θ(n² log n)" : "Θ(n³ log n)";
          const { options, correctAnswer } = makeMcqOptions(rng, correct, [
            `Θ(n^${k})`,
            `Θ(n^${k + 1})`,
            `Θ(n log² n)`,
          ]);
          return {
            id: uid,
            familyId: "dsa-param-master-thm",
            revision: 2,
            subject: "DSA",
            subtopic: "Recurrences — Master Theorem",
            coverageTag: "Algorithms",
            topic: "Master Theorem Case 2",
            type: "MCQ",
            marks: 2,
            difficulty: "Medium",
            prompt: `What is the asymptotic solution to T(n) = ${a}T(n/2) + n^${k} for n > 1?`,
            options,
            correctAnswer,
            explanation: `n^(log₂ ${a}) = n^${k} matches f(n), giving ${correct}.`,
          };
        }
        if (v === 1) {
          const k = randInt(rng, 2, 5);
          const n = randInt(rng, 3, 5);
          // sum_{i=1..n} (i + k) = n*(n+1)/2 + n*k
          const ans = (n * (n + 1)) / 2 + n * k;
          return {
            id: uid,
            familyId: "dsa-param-c-rec-trace",
            revision: 2,
            subject: "DSA",
            subtopic: "C — Recursive Tracing",
            coverageTag: "C Programming",
            topic: "Recursive Return Accumulation",
            type: "NAT",
            marks: 2,
            difficulty: "Medium",
            prompt: `What integer value does \`rec(${n})\` return for the C function shown below?`,
            codeSnippet: `int rec(int x) {\n  if (x <= 0) return 0;\n  return x + ${k} + rec(x - 1);\n}`,
            correctAnswer: String(ans),
            explanation: `Each frame x = 1..${n} adds (x + ${k}): Σx = ${(n * (n + 1)) / 2} and ${n}×${k} = ${n * k}, totaling ${ans}.`,
          };
        }
        const d1 = pick(rng, [10, 20]);
        const d2 = pick(rng, [30, 40]);
        const d3 = pick(rng, [5, 10]);
        const d4 = pick(rng, [50, 60]);
        const costLeftFirst = d1 * d2 * d3 + d1 * d3 * d4;
        const costRightFirst = d2 * d3 * d4 + d1 * d2 * d4;
        const best = Math.min(costLeftFirst, costRightFirst);
        return {
          id: uid,
          familyId: "dsa-param-matrix-chain",
          revision: 2,
          subject: "DSA",
          subtopic: "Dynamic Programming — Matrix Chain",
          coverageTag: "Algorithms",
          topic: "Matrix Chain Multiplication",
          type: "NAT",
          marks: 2,
          difficulty: "Medium",
          prompt: `Three matrices A₁ (${d1}×${d2}), A₂ (${d2}×${d3}), and A₃ (${d3}×${d4}) are multiplied. What is the minimum number of scalar multiplications?`,
          correctAnswer: String(best),
          explanation: `((A₁A₂)A₃) = ${costLeftFirst}; (A₁(A₂A₃)) = ${costRightFirst}. Minimum = ${best}.`,
        };
      }
    }

    case "TOC": {
      if (marks === 1) {
        const mod = pick(rng, [3, 5, 6, 7]);
        return {
          id: uid,
          familyId: "toc-param-dfa-modk",
          revision: 2,
          subject: "TOC",
          subtopic: "Finite Automata — Minimization",
          topic: "Binary Divisibility DFA States",
          type: "NAT",
          marks: 1,
          difficulty: "Easy",
          prompt: `What is the minimum number of states in a DFA over {0, 1} accepting binary strings whose value is divisible by ${mod}?`,
          correctAnswer: String(mod),
          explanation: `${mod} distinct remainders mod ${mod} require ${mod} Myhill-Nerode classes.`,
        };
      } else {
        const len = randInt(rng, 3, 6);
        const minStates = len + 2;
        const { options, correctAnswer } = makeMcqOptions(rng, String(minStates), [
          String(len),
          String(len + 1),
          String(2 ** len),
        ]);
        return {
          id: uid,
          familyId: "toc-param-dfa-prefix",
          revision: 2,
          subject: "TOC",
          subtopic: "Finite Automata — Construction",
          topic: "Prefix-Matching DFA States",
          type: "MCQ",
          marks: 2,
          difficulty: "Medium",
          prompt: `What is the minimum number of states in a complete DFA over {a, b} accepting all strings starting with '${"a".repeat(len - 1)}b'?`,
          options,
          correctAnswer,
          explanation: `${len + 1} states to verify prefix of length ${len} plus 1 dead trap state = ${minStates}.`,
        };
      }
    }

    case "CD": {
      if (marks === 1) {
        const varName = pick(rng, ["sum", "val", "cnt", "res"]);
        return {
          id: uid,
          familyId: "cd-param-lex-tokens",
          revision: 2,
          subject: "CD",
          subtopic: "Lexical Analysis",
          topic: "C Lexical Token Count",
          type: "NAT",
          marks: 1,
          difficulty: "Easy",
          prompt: `How many lexical tokens are produced by a standard C scanner for: int ${varName} = a + b * 10;`,
          correctAnswer: "9",
          explanation: `Tokens: int, ${varName}, =, a, +, b, *, 10, ; ⇒ 9 tokens.`,
        };
      } else {
        const k = randInt(rng, 2, 5);
        const { options, correctAnswer } = makeMcqOptions(rng, "LL(1) and SLR(1)", [
          "Ambiguous, cannot be parsed by any LR parser",
          "LALR(1) only, not LL(1)",
          "Left-recursive, requires transformation before LL(1)",
        ]);
        return {
          id: uid,
          familyId: "cd-param-ll1-slr1",
          revision: 2,
          subject: "CD",
          subtopic: "Parsing — LL vs LR",
          topic: "LL(1) and SLR(1) Compatibility",
          type: "MCQ",
          marks: 2,
          difficulty: "Medium",
          prompt: `Consider S → aS | b (matching ${k - 1}+ 'a's before 'b'). Which statement holds?`,
          options,
          correctAnswer,
          explanation: `Disjoint FIRST sets {a} and {b} with right recursion make the grammar both LL(1) and SLR(1).`,
        };
      }
    }

    case "OS": {
      if (marks === 1) {
        const procs = randInt(rng, 3, 6);
        const maxNeed = randInt(rng, 3, 5);
        const minRes = procs * (maxNeed - 1) + 1;
        return {
          id: uid,
          familyId: "os-param-deadlock-min",
          revision: 2,
          subject: "OS",
          subtopic: "Deadlocks",
          topic: "Minimum Deadlock-Free Resources",
          type: "NAT",
          marks: 1,
          difficulty: "Easy",
          prompt: `${procs} processes each need at most ${maxNeed} units of identical resource R. What is the minimum number of units of R guaranteeing deadlock freedom?`,
          correctAnswer: String(minRes),
          explanation: `P(K - 1) + 1 = ${procs}(${maxNeed - 1}) + 1 = ${minRes}.`,
        };
      } else {
        const b1 = randInt(rng, 3, 6);
        const b2 = randInt(rng, 2, 5);
        const b3 = randInt(rng, 4, 8);
        const sorted = [b1, b2, b3].sort((x, y) => x - y);
        const avgWait = +((sorted[0] + (sorted[0] + sorted[1])) / 3).toFixed(2);
        return {
          id: uid,
          familyId: "os-param-sjf-avg",
          revision: 2,
          subject: "OS",
          subtopic: "CPU Scheduling — SJF",
          topic: "Non-Preemptive SJF Waiting Time",
          type: "NAT",
          marks: 2,
          difficulty: "Medium",
          prompt: `P1, P2, P3 arrive at t = 0 with burst times ${b1}, ${b2}, ${b3} ms. Under non-preemptive SJF, what is the average waiting time in ms?`,
          correctAnswer: String(avgWait),
          natTolerance: 0.05,
          explanation: `Order ${sorted.join(", ")} ⇒ waits 0, ${sorted[0]}, ${sorted[0] + sorted[1]} ⇒ avg = ${avgWait} ms.`,
        };
      }
    }

    case "DBMS": {
      if (marks === 1) {
        const n = randInt(rng, 4, 6);
        const superkeys = 2 ** (n - 1);
        const { options, correctAnswer } = makeMcqOptions(rng, String(superkeys), [
          String(2 ** n),
          String(2 ** (n - 2)),
          String(n),
        ]);
        return {
          id: uid,
          familyId: "dbms-param-superkeys",
          revision: 2,
          subject: "DBMS",
          subtopic: "Keys & Dependencies",
          topic: "Superkey Count",
          type: "MCQ",
          marks: 1,
          difficulty: "Easy",
          prompt: `A relation R has ${n} attributes and a single candidate key of 1 attribute. How many superkeys does R have?`,
          options,
          correctAnswer,
          explanation: `The 1 key attribute is fixed; remaining ${n - 1} attributes yield 2^${n - 1} = ${superkeys} superkeys.`,
        };
      } else {
        const blockB = pick(rng, [512, 1024, 2048]);
        const keyB = pick(rng, [8, 12, 16]);
        const ptrB = pick(rng, [4, 8]);
        const orderP = Math.floor((blockB + keyB) / (ptrB + keyB));
        return {
          id: uid,
          familyId: "dbms-param-bplustree",
          revision: 2,
          subject: "DBMS",
          subtopic: "Indexing — B+ Trees",
          topic: "B+ Tree Internal Node Order",
          type: "NAT",
          marks: 2,
          difficulty: "Medium",
          prompt: `In a B+ tree with block size ${blockB} B, key size ${keyB} B, and block pointer size ${ptrB} B, what is the maximum order p of an internal node?`,
          correctAnswer: String(orderP),
          explanation: `p·${ptrB} + (p - 1)·${keyB} ≤ ${blockB} ⇒ p = ⌊(${blockB}+${keyB})/(${ptrB}+${keyB})⌋ = ${orderP}.`,
        };
      }
    }

    case "CN": {
      if (marks === 1) {
        const prefix = pick(rng, [25, 26, 27, 28, 29]);
        const hostBits = 32 - prefix;
        const usable = 2 ** hostBits - 2;
        return {
          id: uid,
          familyId: "cn-param-cidr-hosts",
          revision: 2,
          subject: "CN",
          subtopic: "IPv4 Addressing",
          topic: "Usable Hosts in CIDR Block",
          type: "NAT",
          marks: 1,
          difficulty: "Easy",
          prompt: `How many usable host IPv4 addresses exist in a /${prefix} subnet?`,
          correctAnswer: String(usable),
          explanation: `Host bits = 32 - ${prefix} = ${hostBits}. Usable hosts = 2^${hostBits} - 2 = ${usable}.`,
        };
      } else {
        const bwMbps = pick(rng, [1, 2, 4, 8]);
        const frameBytes = pick(rng, [1000, 1500, 2000]);
        const propMs = pick(rng, [10, 15, 20, 25]);
        const ttMs = (frameBytes * 8) / (bwMbps * 1000);
        const rttMs = 2 * propMs;
        const eff = +((ttMs / (ttMs + rttMs)) * 100).toFixed(2);
        return {
          id: uid,
          familyId: "cn-param-stop-wait",
          revision: 2,
          subject: "CN",
          subtopic: "Data Link — Utilization",
          topic: "Stop-and-Wait Channel Efficiency",
          type: "NAT",
          marks: 2,
          difficulty: "Medium",
          prompt: `A ${bwMbps} Mb/s link has one-way propagation delay ${propMs} ms and sends ${frameBytes}-byte frames via Stop-and-Wait ARQ (negligible ACK time). What is the link utilization percentage?`,
          correctAnswer: String(eff),
          natTolerance: 0.05,
          explanation: `T_t = ${ttMs.toFixed(2)} ms, RTT = ${rttMs} ms ⇒ η = ${eff}%.`,
        };
      }
    }
  }
}

export function templateToQuestion(
  tpl: QuestionTemplate,
  qNo: number,
  source: "curated" | "parametric" | "llm" | "nptel"
): Question {
  const originBadge =
    tpl.originBadge ??
    (tpl.isWorkedExample
      ? "WORKED"
      : source === "nptel"
        ? "NPTEL"
        : source === "llm"
          ? "AI"
          : source === "curated"
            ? "PYQ"
            : "NEW");

  const detailedSolution =
    tpl.detailedSolution ??
    `Concept: ${tpl.topic} (${tpl.subject})\n\nStep-by-Step Solution:\n${tpl.explanation}\n\nFinal Answer: ${
      Array.isArray(tpl.correctAnswer)
        ? tpl.correctAnswer.join(", ")
        : String(tpl.correctAnswer)
    }${
      tpl.misconception ? `\n\nCommon Mistake to Avoid: ${tpl.misconception}` : ""
    }${
      tpl.type === "MCQ"
        ? `\n\nExam Tip: Verify option ${String(tpl.correctAnswer)} carefully to avoid -${
            tpl.marks === 1 ? "1/3" : "2/3"
          } negative marking.`
        : ""
    }`;

  return {
    id: tpl.id,
    qNo,
    familyId: tpl.familyId,
    revision: tpl.revision ?? 2,
    section: tpl.subject === "GA" ? "General Aptitude" : "Technical & Engineering Mathematics",
    subject: tpl.subject,
    subtopic: tpl.subtopic,
    coverageTag: tpl.coverageTag,
    topic: tpl.topic,
    type: tpl.type,
    marks: tpl.marks,
    negativeMarks: tpl.type === "MCQ" ? (tpl.marks === 1 ? 1 / 3 : 2 / 3) : 0,
    difficulty: tpl.difficulty,
    prompt: tpl.prompt,
    codeSnippet: tpl.codeSnippet,
    diagramSvg: tpl.diagramSvg,
    options: tpl.options,
    correctAnswer: tpl.correctAnswer,
    natTolerance: tpl.natTolerance,
    explanation: tpl.explanation,
    detailedSolution,
    reasoningSteps: tpl.reasoningSteps,
    misconception: tpl.misconception,
    source,
    originBadge,
    pyqRef: tpl.pyqRef,
    gateOverflowUrl: tpl.gateOverflowUrl,
    isWorkedExample: tpl.isWorkedExample,
  };
}
