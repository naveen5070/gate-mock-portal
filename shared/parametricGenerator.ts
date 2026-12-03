import type { Question, SubjectCode } from "./types";
import type { QuestionTemplate } from "./types";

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

function makeMcqOptions(
  rng: () => number,
  correctText: string,
  distractors: string[]
): { options: { key: "A" | "B" | "C" | "D"; text: string }[]; correctAnswer: "A" | "B" | "C" | "D" } {
  const unique = Array.from(new Set([correctText, ...distractors])).slice(0, 4);
  while (unique.length < 4) {
    unique.push(`${correctText} (variant ${unique.length})`);
  }
  // Fisher-Yates shuffle
  for (let i = unique.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [unique[i], unique[j]] = [unique[j], unique[i]];
  }
  const keys: ("A" | "B" | "C" | "D")[] = ["A", "B", "C", "D"];
  const options = keys.map((key, idx) => ({ key, text: unique[idx] }));
  const correctKey = keys[unique.indexOf(correctText)];
  return { options, correctAnswer: correctKey };
}

export function generateParametricQuestion(
  subject: SubjectCode,
  marks: 1 | 2,
  seed: number,
  uid: string
): QuestionTemplate {
  const rng = createRng(seed);

  switch (subject) {
    case "GA": {
      if (marks === 1) {
        const variant = randInt(rng, 0, 2);
        if (variant === 0) {
          const p = randInt(rng, 2, 9);
          const q = randInt(rng, 10, 25);
          const base = randInt(rng, 2, 6);
          const ans = base * (q + 1);
          // Arithmetic progression or work-rate
          const daysA = pick(rng, [10, 12, 15, 20, 24, 30]);
          const daysB = pick(rng, [15, 20, 30, 40, 60]);
          const lcm = (daysA * daysB) / gcd(daysA, daysB);
          const rate = lcm / daysA + lcm / daysB;
          const together = +(lcm / rate).toFixed(2);
          if (Number.isInteger(together)) {
            const { options, correctAnswer } = makeMcqOptions(rng, `${together} days`, [
              `${together + 2} days`,
              `${Math.max(2, together - 2)} days`,
              `${Math.round((daysA + daysB) / 2)} days`,
            ]);
            return {
              id: uid,
              subject: "GA",
              topic: "Time & Work",
              type: "MCQ",
              marks: 1,
              difficulty: "Easy",
              prompt: `Pipe A can fill a tank in ${daysA} hours and Pipe B can fill the same tank in ${daysB} hours. If both pipes are opened together, how many hours will it take to fill the tank?`.replace(/days/g, "hours"),
              options: options.map((o) => ({ ...o, text: o.text.replace("days", "hours") })),
              correctAnswer,
              explanation: `Combined rate = 1/${daysA} + 1/${daysB} = ${rate}/${lcm} per hour. Time = ${lcm}/${rate} = ${together} hours.`,
            };
          }
          // Fallback modular remainder
          const mod = pick(rng, [5, 7, 9, 11]);
          const k = randInt(rng, 2, 6);
          const r1 = randInt(rng, 1, mod - 1);
          const ansRem = (r1 * r1 + p) % mod;
          void ans;
          return {
            id: uid,
            subject: "GA",
            topic: "Number Systems",
            type: "NAT",
            marks: 1,
            difficulty: "Easy",
            prompt: `When a positive integer n is divided by ${mod}, the remainder is ${r1}. What is the remainder when (n² + ${p}) is divided by ${mod}?`,
            correctAnswer: String(ansRem),
            explanation: `Since n ≡ ${r1} (mod ${mod}), n² + ${p} ≡ ${r1}² + ${p} = ${r1 * r1 + p} ≡ ${ansRem} (mod ${mod}).`,
          };
        }
        if (variant === 1) {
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
            subject: "GA",
            topic: "Percentages",
            type: "MCQ",
            marks: 1,
            difficulty: "Easy",
            prompt: `The price of a workstation is first increased by ${inc}% and subsequently decreased by ${dec}%. What is the net percentage change in its price?`,
            options,
            correctAnswer,
            explanation: `Net % change = ${inc} - ${dec} - (${inc} × ${dec})/100 = ${net}%, which is a ${absNet}% ${sign}.`,
          };
        }
        // Ratio / Average
        const n1 = randInt(rng, 4, 8);
        const avg1 = randInt(rng, 20, 40);
        const newAvg = avg1 + randInt(rng, 2, 5);
        const addedVal = newAvg * (n1 + 1) - avg1 * n1;
        return {
          id: uid,
          subject: "GA",
          topic: "Averages",
          type: "NAT",
          marks: 1,
          difficulty: "Easy",
          prompt: `The average score of ${n1} students in a quiz is ${avg1}. When one more student's score is included, the average becomes ${newAvg}. What is the score of the newly included student?`,
          correctAnswer: String(addedVal),
          explanation: `New sum = ${n1 + 1} × ${newAvg} = ${(n1 + 1) * newAvg}. Old sum = ${n1} × ${avg1} = ${n1 * avg1}. New score = ${(n1 + 1) * newAvg} - ${n1 * avg1} = ${addedVal}.`,
        };
      } else {
        // 2-mark GA
        const variant = randInt(rng, 0, 1);
        if (variant === 0) {
          const speedA = pick(rng, [40, 50, 60, 72]);
          const speedB = pick(rng, [30, 45, 54, 60]);
          const timeH = randInt(rng, 2, 5);
          const dist = (speedA + speedB) * timeH;
          const { options, correctAnswer } = makeMcqOptions(rng, `${timeH} hours`, [
            `${timeH + 1} hours`,
            `${Math.max(1, timeH - 1)} hours`,
            `${timeH + 2} hours`,
          ]);
          return {
            id: uid,
            subject: "GA",
            topic: "Speed, Time & Distance",
            type: "MCQ",
            marks: 2,
            difficulty: "Medium",
            prompt: `Two cities P and Q are ${dist} km apart. Train X leaves P toward Q at ${speedA} km/h at 9:00 AM, and Train Y leaves Q toward P at ${speedB} km/h at the same time. After how many hours do they cross each other?`,
            options,
            correctAnswer,
            explanation: `Relative speed = ${speedA} + ${speedB} = ${speedA + speedB} km/h. Time = ${dist} / ${speedA + speedB} = ${timeH} hours.`,
          };
        }
        const total = pick(rng, [120, 150, 180, 200]);
        const pctA = pick(rng, [40, 45, 50, 55]);
        const pctB = pick(rng, [30, 35, 40]);
        const bothPct = pick(rng, [10, 15, 20]);
        const neither = total - Math.round((total * (pctA + pctB - bothPct)) / 100);
        return {
          id: uid,
          subject: "GA",
          topic: "Quantitative Venn Diagrams",
          type: "NAT",
          marks: 2,
          difficulty: "Medium",
          prompt: `In a survey of ${total} engineers, ${pctA}% know Python, ${pctB}% know Rust, and ${bothPct}% know both languages. How many engineers know NEITHER Python nor Rust?`,
          correctAnswer: String(neither),
          explanation: `Percentage knowing at least one = ${pctA} + ${pctB} - ${bothPct} = ${pctA + pctB - bothPct}%. Neither = ${100 - (pctA + pctB - bothPct)}% of ${total} = ${neither}.`,
        };
      }
    }

    case "EM": {
      if (marks === 1) {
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
          subject: "EM",
          topic: "Linear Algebra — Trace & Eigenvalues",
          type: "MCQ",
          marks: 1,
          difficulty: "Easy",
          prompt: `Consider the 2 × 2 matrix M = [[${a}, ${b}], [${c}, ${d}]]. What is the sum of the eigenvalues of M?`,
          options,
          correctAnswer,
          explanation: `The sum of eigenvalues of any square matrix equals its trace: ${a} + ${d} = ${trace}.`,
        };
      } else {
        const l1 = randInt(rng, 1, 4);
        const l2 = randInt(rng, 2, 5);
        const k = randInt(rng, 1, 4);
        const detVal = (l1 * l1 + k) * (l2 * l2 + k);
        return {
          id: uid,
          subject: "EM",
          topic: "Linear Algebra — Matrix Polynomials",
          type: "NAT",
          marks: 2,
          difficulty: "Medium",
          prompt: `A 2 × 2 matrix A has eigenvalues ${l1} and ${l2}. What is the determinant of the matrix (A² + ${k}I)?`,
          correctAnswer: String(detVal),
          explanation: `Eigenvalues of A² + ${k}I are (${l1}² + ${k}) = ${l1 * l1 + k} and (${l2}² + ${k}) = ${l2 * l2 + k}. Determinant = ${l1 * l1 + k} × ${l2 * l2 + k} = ${detVal}.`,
        };
      }
    }

    case "DMS": {
      if (marks === 1) {
        const n = randInt(rng, 4, 8);
        const edges = (n * (n - 1)) / 2;
        const { options, correctAnswer } = makeMcqOptions(rng, String(edges), [
          String(edges - n),
          String(n * n),
          String(edges + 2),
        ]);
        return {
          id: uid,
          subject: "DMS",
          topic: "Graph Theory — Complete Graphs",
          type: "MCQ",
          marks: 1,
          difficulty: "Easy",
          prompt: `How many edges are present in the complete undirected graph K_${n}?`,
          options,
          correctAnswer,
          explanation: `A complete graph K_n has C(n, 2) = n(n - 1)/2 = ${n} × ${n - 1} / 2 = ${edges} edges.`,
        };
      } else {
        const v = pick(rng, [8, 10, 12, 14, 16]);
        const deg = pick(rng, [3, 4]);
        const e = (v * deg) / 2;
        const faces = 2 - v + e;
        return {
          id: uid,
          subject: "DMS",
          topic: "Planar Graphs — Euler's Formula",
          type: "NAT",
          marks: 2,
          difficulty: "Medium",
          prompt: `A connected planar simple graph has ${v} vertices and every vertex has degree ${deg}. How many faces (regions) are there in its planar embedding?`,
          correctAnswer: String(faces),
          explanation: `Total edges E = (${v} × ${deg}) / 2 = ${e}. By Euler's formula V - E + F = 2, F = 2 - ${v} + ${e} = ${faces}.`,
        };
      }
    }

    case "DLD": {
      if (marks === 1) {
        const mod = randInt(rng, 9, 60);
        const ff = Math.ceil(Math.log2(mod));
        return {
          id: uid,
          subject: "DLD",
          topic: "Sequential Circuits — Mod Counters",
          type: "NAT",
          marks: 1,
          difficulty: "Easy",
          prompt: `What is the minimum number of flip-flops required to implement a synchronous Mod-${mod} counter?`,
          correctAnswer: String(ff),
          explanation: `Minimum flip-flops n must satisfy 2^n ≥ ${mod}. Since 2^${ff - 1} = ${2 ** (ff - 1)} < ${mod} and 2^${ff} = ${2 ** ff} ≥ ${mod}, n = ${ff}.`,
        };
      } else {
        const a = randInt(rng, 10, 50);
        const hexVal = (256 - a).toString(16).toUpperCase().padStart(2, "0");
        const { options, correctAnswer } = makeMcqOptions(rng, `-${a}`, [
          `${256 - a}`,
          `-${a + 1}`,
          `-${a - 2}`,
        ]);
        return {
          id: uid,
          subject: "DLD",
          topic: "Signed 2's Complement",
          type: "MCQ",
          marks: 2,
          difficulty: "Medium",
          prompt: `An 8-bit register stores the 2's complement signed integer 0x${hexVal}. What is its decimal value?`,
          options,
          correctAnswer,
          explanation: `0x${hexVal} = ${256 - a} unsigned. Since MSB is 1, signed 2's complement value = ${256 - a} - 256 = -${a}.`,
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
          subject: "COA",
          topic: "Cache Performance — EMAT",
          type: "NAT",
          marks: 1,
          difficulty: "Easy",
          prompt: `A processor has a cache hit rate of ${hitRate}%, cache access time of ${cacheTime} ns, and main memory access time of ${memTime} ns (accessed sequentially on a cache miss). What is the effective memory access time (EMAT) in ns?`,
          correctAnswer: String(emat),
          natTolerance: 0.05,
          explanation: `EMAT = h × t_c + (1 - h) × (t_c + t_m) = ${hitRate / 100} × ${cacheTime} + ${(1 - hitRate / 100).toFixed(2)} × (${cacheTime} + ${memTime}) = ${emat} ns.`,
        };
      } else {
        const addrBits = pick(rng, [32, 36]);
        const cacheKB = pick(rng, [32, 64, 128]);
        const ways = pick(rng, [2, 4, 8]);
        const blockB = pick(rng, [32, 64]);
        const offsetBits = Math.log2(blockB);
        const totalBlocks = (cacheKB * 1024) / blockB;
        const sets = totalBlocks / ways;
        const indexBits = Math.log2(sets);
        const tagBits = addrBits - indexBits - offsetBits;
        return {
          id: uid,
          subject: "COA",
          topic: "Cache Organization",
          type: "NAT",
          marks: 2,
          difficulty: "Medium",
          prompt: `A ${cacheKB} KB ${ways}-way set-associative cache uses ${blockB}-byte blocks and ${addrBits}-bit physical addresses. How many bits are in the TAG field?`,
          correctAnswer: String(tagBits),
          explanation: `Offset = log₂(${blockB}) = ${offsetBits} bits. Sets = (${cacheKB}×1024 / ${blockB}) / ${ways} = ${sets} ⇒ Index = ${indexBits} bits. Tag = ${addrBits} - ${indexBits} - ${offsetBits} = ${tagBits} bits.`,
        };
      }
    }

    case "DSA": {
      if (marks === 1) {
        const x = randInt(rng, 2, 6);
        const y = randInt(rng, 3, 7);
        const arr = [x, x + 3, x + 7, x + 12, x + 18];
        const idx = randInt(rng, 1, 3);
        const ans = arr[idx] + y;
        return {
          id: uid,
          subject: "DSA",
          topic: "C Pointers & Expressions",
          type: "NAT",
          marks: 1,
          difficulty: "Easy",
          prompt: `What integer does the following C snippet print?`,
          codeSnippet: `int arr[] = {${arr.join(", ")}};\nint *p = arr + ${idx};\nprintf("%d", *p + ${y});`,
          correctAnswer: String(ans),
          explanation: `p points to arr[${idx}] = ${arr[idx]}. Thus *p + ${y} = ${arr[idx]} + ${y} = ${ans}.`,
        };
      } else {
        const variant = randInt(rng, 0, 1);
        if (variant === 0) {
          const a = pick(rng, [2, 4, 8]);
          const b = 2;
          const k = Math.log2(a);
          const correct = k === 1 ? "Θ(n log n)" : k === 2 ? "Θ(n² log n)" : "Θ(n³ log n)";
          const { options, correctAnswer } = makeMcqOptions(rng, correct, [
            `Θ(n^${k})`,
            `Θ(n^${k + 1})`,
            `Θ(n log² n)`,
          ]);
          return {
            id: uid,
            subject: "DSA",
            topic: "Master Theorem",
            type: "MCQ",
            marks: 2,
            difficulty: "Medium",
            prompt: `What is the asymptotic solution to the recurrence T(n) = ${a}T(n/${b}) + n^${k} for n > 1?`,
            options,
            correctAnswer,
            explanation: `n^(log_${b} ${a}) = n^${k}, which matches f(n) = n^${k}. By Case 2 of the Master Theorem, T(n) = ${correct}.`,
          };
        }
        // Binary tree nodes from leaves
        const leaves = randInt(rng, 12, 35);
        const internal = leaves - 1;
        return {
          id: uid,
          subject: "DSA",
          topic: "Full Binary Trees",
          type: "NAT",
          marks: 2,
          difficulty: "Medium",
          prompt: `In a strict (full) binary tree where every internal node has exactly 2 children, there are ${leaves} leaf nodes. How many total nodes are in the tree?`,
          correctAnswer: String(leaves + internal),
          explanation: `In a full binary tree, internal nodes = L - 1 = ${leaves} - 1 = ${internal}. Total nodes = ${leaves} + ${internal} = ${leaves + internal}.`,
        };
      }
    }

    case "TOC": {
      if (marks === 1) {
        const mod = pick(rng, [3, 4, 5, 6, 7]);
        return {
          id: uid,
          subject: "TOC",
          topic: "Minimal DFA",
          type: "NAT",
          marks: 1,
          difficulty: "Easy",
          prompt: `What is the minimum number of states required in a DFA over Σ = {0, 1} accepting binary strings whose decimal value is divisible by ${mod}?`,
          correctAnswer: String(mod),
          explanation: `There are ${mod} distinct remainders modulo ${mod}, each corresponding to an equivalence class under Myhill-Nerode. Minimum states = ${mod}.`,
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
          subject: "TOC",
          topic: "DFA Construction",
          type: "MCQ",
          marks: 2,
          difficulty: "Medium",
          prompt: `What is the minimum number of states in a DFA over {a, b} that accepts all strings starting with '${"a".repeat(len - 1)}b'?`,
          options,
          correctAnswer,
          explanation: `Prefix matching of length ${len} requires ${len + 1} states (from start state q₀ through accepting state q_${len}) plus 1 dead/trap state = ${minStates} states.`,
        };
      }
    }

    case "CD": {
      if (marks === 1) {
        const varName = pick(rng, ["sum", "val", "cnt", "res"]);
        return {
          id: uid,
          subject: "CD",
          topic: "Lexical Analysis",
          type: "NAT",
          marks: 1,
          difficulty: "Easy",
          prompt: `How many lexical tokens are produced by a standard C scanner for the statement: int ${varName} = a + b * 10;`,
          correctAnswer: "9",
          explanation: `Tokens: (1) int, (2) ${varName}, (3) =, (4) a, (5) +, (6) b, (7) *, (8) 10, (9) ;. Total = 9 tokens.`,
        };
      } else {
        const k = randInt(rng, 2, 5);
        const { options, correctAnswer } = makeMcqOptions(rng, "LL(1) and SLR(1)", [
          "Ambiguous, cannot be parsed by any LR parser",
          "LALR(1) only, not LL(1)",
          "Left-recursive, requires elimination before LL(1)",
        ]);
        return {
          id: uid,
          subject: "CD",
          topic: "Grammar Classification",
          type: "MCQ",
          marks: 2,
          difficulty: "Medium",
          prompt: `Consider the grammar S → aS | b (where terminal 'a' repeats ${k - 1}+ times before 'b'). Which statement holds true?`,
          options,
          correctAnswer,
          explanation: `FIRST(aS) = {a} and FIRST(b) = {b} are disjoint with no left recursion or ε-conflicts, so the grammar is both LL(1) and SLR(1).`,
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
          subject: "OS",
          topic: "Deadlock Prevention",
          type: "NAT",
          marks: 1,
          difficulty: "Easy",
          prompt: `A system has ${procs} processes, each requiring a maximum of ${maxNeed} units of resource type R. What is the minimum number of units of R needed to guarantee deadlock freedom?`,
          correctAnswer: String(minRes),
          explanation: `Deadlock-free threshold = P × (K - 1) + 1 = ${procs} × (${maxNeed} - 1) + 1 = ${minRes}.`,
        };
      } else {
        // FCFS / SJF burst calculation
        const b1 = randInt(rng, 3, 6);
        const b2 = randInt(rng, 2, 5);
        const b3 = randInt(rng, 4, 8);
        const sorted = [b1, b2, b3].sort((x, y) => x - y);
        // All arrive at t=0, SJF avg waiting time
        const w1 = 0;
        const w2 = sorted[0];
        const w3 = sorted[0] + sorted[1];
        const avgWait = +((w1 + w2 + w3) / 3).toFixed(2);
        return {
          id: uid,
          subject: "OS",
          topic: "CPU Scheduling (SJF)",
          type: "NAT",
          marks: 2,
          difficulty: "Medium",
          prompt: `Three processes P1, P2, P3 all arrive at time t = 0 with CPU burst times ${b1}, ${b2}, and ${b3} ms respectively. Under non-preemptive Shortest Job First (SJF) scheduling, what is the average waiting time (in ms)? (Round to 2 decimal places)`,
          correctAnswer: String(avgWait),
          natTolerance: 0.05,
          explanation: `Sorted burst times: ${sorted.join(", ")}. Waiting times: 0, ${w2}, ${w3}. Average = (0 + ${w2} + ${w3}) / 3 = ${avgWait} ms.`,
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
          subject: "DBMS",
          topic: "Keys & Functional Dependencies",
          type: "MCQ",
          marks: 1,
          difficulty: "Easy",
          prompt: `A relation R has ${n} attributes and a single candidate key consisting of 1 attribute. How many superkeys does R have?`,
          options,
          correctAnswer,
          explanation: `The 1 candidate key attribute must be present; the remaining ${n - 1} attributes can be included or excluded independently, giving 2^${n - 1} = ${superkeys} superkeys.`,
        };
      } else {
        const blockB = pick(rng, [512, 1024, 2048]);
        const keyB = pick(rng, [8, 12, 16]);
        const ptrB = pick(rng, [4, 8]);
        const orderP = Math.floor((blockB + keyB) / (ptrB + keyB));
        return {
          id: uid,
          subject: "DBMS",
          topic: "B+ Tree Indexing",
          type: "NAT",
          marks: 2,
          difficulty: "Medium",
          prompt: `In a B+ tree with disk block size ${blockB} bytes, search key size ${keyB} bytes, and block pointer size ${ptrB} bytes, what is the maximum number of block pointers (order p) in an internal node?`,
          correctAnswer: String(orderP),
          explanation: `p × ${ptrB} + (p - 1) × ${keyB} ≤ ${blockB} ⇒ ${ptrB + keyB}p ≤ ${blockB + keyB} ⇒ p = ⌊${blockB + keyB}/${ptrB + keyB}⌋ = ${orderP}.`,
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
          subject: "CN",
          topic: "IPv4 CIDR Subnetting",
          type: "NAT",
          marks: 1,
          difficulty: "Easy",
          prompt: `How many usable host IP addresses are available in an IPv4 network with CIDR prefix /${prefix}?`,
          correctAnswer: String(usable),
          explanation: `Host bits = 32 - ${prefix} = ${hostBits}. Usable hosts = 2^${hostBits} - 2 = ${usable}.`,
        };
      } else {
        const bwMbps = pick(rng, [1, 2, 4, 8]);
        const frameBytes = pick(rng, [1000, 1500, 2000]);
        const propMs = pick(rng, [10, 15, 20, 25]);
        const ttMs = (frameBytes * 8) / (bwMbps * 1000); // ms
        const rttMs = 2 * propMs;
        const eff = +((ttMs / (ttMs + rttMs)) * 100).toFixed(2);
        return {
          id: uid,
          subject: "CN",
          topic: "Stop-and-Wait Efficiency",
          type: "NAT",
          marks: 2,
          difficulty: "Medium",
          prompt: `A ${bwMbps} Mbps link has one-way propagation delay ${propMs} ms and sends ${frameBytes}-byte frames using Stop-and-Wait ARQ (negligible ACK & processing times). What is the channel utilization percentage? (Round to 2 decimal places)`,
          correctAnswer: String(eff),
          natTolerance: 0.05,
          explanation: `T_t = (${frameBytes} × 8) / (${bwMbps}×10⁶) = ${ttMs.toFixed(2)} ms. RTT = 2 × ${propMs} = ${rttMs} ms. Utilization = ${ttMs.toFixed(2)} / (${ttMs.toFixed(2)} + ${rttMs}) × 100 = ${eff}%.`,
        };
      }
    }
  }
}

function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b);
}

export function templateToQuestion(
  tpl: QuestionTemplate,
  qNo: number,
  source: "parametric" | "llm"
): Question {
  const originBadge = tpl.originBadge ?? (source === "llm" ? "AI" : "NEW");

  const detailedSolution =
    tpl.detailedSolution ??
    `Concept: ${tpl.topic} (${tpl.subject})\n\nStep-by-Step Solution:\n${tpl.explanation}\n\nFinal Answer: ${
      Array.isArray(tpl.correctAnswer)
        ? tpl.correctAnswer.join(", ")
        : String(tpl.correctAnswer)
    }${
      tpl.type === "MCQ"
        ? `\n\nExam Tip: Double-check option ${String(tpl.correctAnswer)} against boundary conditions to avoid -${
            tpl.marks === 1 ? "1/3" : "2/3"
          } negative marking.`
        : ""
    }`;

  return {
    id: tpl.id,
    qNo,
    section: tpl.subject === "GA" ? "General Aptitude" : "Technical & Engineering Mathematics",
    subject: tpl.subject,
    topic: tpl.topic,
    type: tpl.type,
    marks: tpl.marks,
    negativeMarks: tpl.type === "MCQ" ? (tpl.marks === 1 ? 1 / 3 : 2 / 3) : 0,
    difficulty: tpl.difficulty,
    prompt: tpl.prompt,
    codeSnippet: tpl.codeSnippet,
    options: tpl.options,
    correctAnswer: tpl.correctAnswer,
    natTolerance: tpl.natTolerance,
    explanation: tpl.explanation,
    detailedSolution,
    source,
    originBadge,
  };
}
