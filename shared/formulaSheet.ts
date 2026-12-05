import type { SubjectCode } from "./types";

export interface FormulaEntry {
  id: string;
  subject: SubjectCode;
  topic: string;
  formula: string;
  trapWarning: string;
  microExample: string;
  derivation?: string;
}

export const FORMULA_CHEAT_SHEET: FormulaEntry[] = [
  // ==================== EM (GAP PRIORITY) ====================
  {
    id: "fm-em-1",
    subject: "EM",
    topic: "Rank-Nullity & System of Linear Equations",
    formula: "rank(A) + nullity(A) = n (columns of A, size m × n)\nConsistent iff rank(A) = rank([A|b]); Unique iff rank(A) = n.",
    trapWarning: "For homogeneous Ax = 0, trivial solution x = 0 ALWAYS exists; non-trivial iff rank(A) < n.",
    microExample: "4×6 matrix with rank 3 ⇒ nullity = 6 - 3 = 3.",
    derivation: "Pivot columns count independent constraints (rank), while non-pivot columns become free variables (nullity), whose dimension sums to n.",
  },
  {
    id: "fm-em-2",
    subject: "EM",
    topic: "Eigenvalues & Matrix Polynomials",
    formula: "Σλᵢ = trace(A); Πλᵢ = det(A)\nIf λ is eigenvalue of A, then f(λ) is eigenvalue of f(A) (e.g., A² + kI → λ² + k; A⁻¹ → 1/λ).",
    trapWarning: "Real symmetric matrix ALWAYS has real eigenvalues & orthogonal eigenvectors for distinct λ.",
    microExample: "λ = {2, -1, 3} ⇒ det(A² + 2I) = (4+2)(1+2)(9+2) = 198.",
    derivation: "By Cayley-Hamilton and spectral mapping, Av = λv implies A²v = λ²v, so any polynomial p(A) scales eigenvector v by p(λ).",
  },
  {
    id: "fm-em-3",
    subject: "EM",
    topic: "Standard Limits & L'Hôpital / Taylor Series",
    formula: "sin x = x - x³/3! + ... ; cos x = 1 - x²/2! + ... ; eˣ = 1 + x + x²/2! + ...\nlim(x→∞) (1 + a/x)^(bx) = e^(ab)",
    trapWarning: "Apply L'Hôpital ONLY on 0/0 or ∞/∞ forms; check form after every differentiation!",
    microExample: "lim(x→0) (sin 3x - 3x)/x³ = (-27/6) = -9/2.",
    derivation: "Expanding numerator/denominator around x = 0 via Taylor series cancels leading terms cleanly without repeated derivative errors.",
  },
  {
    id: "fm-em-4",
    subject: "EM",
    topic: "Bayes Theorem, Expectation & Variance",
    formula: "P(A|B) = P(B|A)P(A) / Σ P(B|Aᵢ)P(Aᵢ)\nE[aX + b] = aE[X] + b ; Var(aX + b) = a²Var(X) = a²(E[X²] - (E[X])²)\nBinomial: E[X]=np, Var=npq | Poisson: E[X]=Var=λ",
    trapWarning: "E[X+Y] = E[X]+E[Y] ALWAYS (even if dependent), but Var(X+Y) = Var(X)+Var(Y) ONLY if independent/uncorrelated.",
    microExample: "Unfair coin P(H)=0.6, 3 tosses ⇒ P(X≥2) = 3(0.36)(0.4) + 0.216 = 0.648.",
    derivation: "Variance scales quadratically with constant factors because Var(X) = E[(X - μ)²], making constant shifts +b disappear.",
  },

  // ==================== DMS (GAP PRIORITY) ====================
  {
    id: "fm-dms-1",
    subject: "DMS",
    topic: "Planar Graphs & Handshaking Lemma",
    formula: "Σ deg(v) = 2|E|\nEuler (connected planar): V - E + F = 2 (disconnected with k components: V - E + F = k + 1)\nSimple planar bound: E ≤ 3V - 6 (triangle-free/bipartite: E ≤ 2V - 4)",
    trapWarning: "Check if graph is disconnected or has girth ≥ 4 (bipartite) before applying E ≤ 3V - 6!",
    microExample: "V=12, 4-regular ⇒ 2E = 48 ⇒ E=24 ⇒ F = 2 - 12 + 24 = 14.",
    derivation: "Every face in a simple graph has ≥ 3 bounding edges (≥ 4 if bipartite), giving 3F ≤ 2E combined with V - E + F = 2.",
  },
  {
    id: "fm-dms-2",
    subject: "DMS",
    topic: "Relations, Equivalence Classes & Partial Orders",
    formula: "On n elements: Total = 2^(n²) | Reflexive = 2^(n² - n) | Symmetric = 2^(n(n+1)/2)\nEquivalence relations = Bell number Bₙ (B₁=1, B₂=2, B₃=5, B₄=15, B₅=52)",
    trapWarning: "A relation can be BOTH symmetric and antisymmetric (e.g., identity or empty relation)!",
    microExample: "Number of equivalence relations on {1,2,3,4} is B₄ = 15.",
    derivation: "Diagonal pairs (n) are forced to 1 in reflexive relations; upper-triangle choices determine the lower triangle in symmetric relations.",
  },
  {
    id: "fm-dms-3",
    subject: "DMS",
    topic: "First-Order Logic & Quantifier Negation",
    formula: "¬∀x P(x) ≡ ∃x ¬P(x) ; ¬∃x P(x) ≡ ∀x ¬P(x)\n∀x(P(x)→Q(x)) means 'All P are Q'; ∃x(P(x)∧Q(x)) means 'Some P are Q'.",
    trapWarning: "NEVER pair ∀ with ∧ for 'All P are Q' (use →), and NEVER pair ∃ with → for 'Some P are Q' (use ∧)!",
    microExample: "¬(∀x ∃y (x < y)) ≡ ∃x ∀y (x ≥ y).",
  },
  {
    id: "fm-dms-4",
    subject: "DMS",
    topic: "Groups, Cyclic Generators & Pigeonhole / Inclusion-Exclusion",
    formula: "Lagrange: Order of subgroup H divides |G|.\nGenerators of (Zₙ, +ₙ) = φ(n) = n Π(1 - 1/pᵢ).\nOnto functions A(m)→B(n): Σ(k=0..n) (-1)ᵏ C(n,k)(n-k)ᵐ.",
    trapWarning: "Every group of prime order p is cyclic and abelian; converse of Lagrange holds for cyclic groups, NOT all finite groups.",
    microExample: "Generators of Z₁₂ = φ(12) = 12(1/2)(2/3) = 4.",
  },

  // ==================== COA (GAP PRIORITY) ====================
  {
    id: "fm-coa-1",
    subject: "COA",
    topic: "Cache Memory Bit Splitting (Tag / Index / Offset)",
    formula: "Block Offset = log₂(Block Size in bytes)\nNumber of Sets = (Cache Size / Block Size) / Associativity k\nIndex Bits = log₂(Sets) | Tag Bits = Physical Addr Bits - Index - Offset",
    trapWarning: "Don't forget valid/dirty bits when asked for TOTAL cache metadata size (SRAM bits), NOT data-only size!",
    microExample: "32-bit addr, 64KB 4-way, 64B block: Offset=6, Sets=256 ⇒ Index=8, Tag=18.",
  },
  {
    id: "fm-coa-2",
    subject: "COA",
    topic: "Effective Memory Access Time (EMAT) & Write Policies",
    formula: "Sequential lookup: EMAT = h·t_c + (1 - h)(t_c + t_m)\nSimultaneous lookup: EMAT = h·t_c + (1 - h)·t_m\nWith dirty-block write-back prob d: miss penalty adds d·t_block_write",
    trapWarning: "Read carefully whether miss access is sequential (t_c + t_m) or parallel/simultaneous (t_m), and whether block transfer time is given.",
    microExample: "h=0.9, t_c=5 ns, t_m=50 ns (seq) ⇒ 0.9(5) + 0.1(55) = 10 ns.",
  },
  {
    id: "fm-coa-3",
    subject: "COA",
    topic: "Instruction Pipelining Speedup & CPI",
    formula: "T_pipe = max(stage delays) + latch delay ; f_max = 1 / T_pipe\nCPI_actual = 1 + Stall cycles per instruction\nSpeedup = (k·n·T_nonpipe) / ((k + n - 1 + stalls)·T_pipe)",
    trapWarning: "Non-pipelined stage sum is Σ(stage delays) WITHOUT latch delays!",
    microExample: "Max stage 18ns + latch 2ns = 20ns ⇒ f_max = 50 MHz.",
  },
  {
    id: "fm-coa-4",
    subject: "COA",
    topic: "Disk Latency, Transfer & DMA Cycle Stealing",
    formula: "Avg Rotational Latency = 0.5 × (60 / RPM) seconds\nDisk Access Time = Seek Time + Avg Rotational Latency + Transfer Time",
    trapWarning: "In DMA cycle stealing, CPU is halted only during bus transfer of each word/burst, NOT during device preparation!",
    microExample: "7200 RPM ⇒ 1 rev = 8.33 ms ⇒ Avg latency = 4.17 ms.",
  },

  // ==================== CN (GAP PRIORITY) ====================
  {
    id: "fm-cn-1",
    subject: "CN",
    topic: "IPv4 CIDR Subnetting & Supernetting",
    formula: "Host bits h = 32 - prefix\nUsable hosts = 2^h - 2 (all-0s = Network ID, all-1s = Directed Broadcast)\nRoute Aggregation: Find Longest Common Prefix (LCP) of contiguous CIDR blocks.",
    trapWarning: "Check that aggregated blocks are contiguous AND total count is a power of 2 aligned on block boundary!",
    microExample: "/27 ⇒ h = 5 ⇒ 2⁵ - 2 = 30 usable hosts.",
  },
  {
    id: "fm-cn-2",
    subject: "CN",
    topic: "Sliding Window, Stop-and-Wait & Link Utilization",
    formula: "T_t = Frame Bits / Bandwidth ; T_p = Distance / Speed ; a = T_p / T_t\nStop-and-Wait η = 1 / (1 + 2a) = T_t / (T_t + RTT)\nSliding Window W: η = min(1, W / (1 + 2a)); Optimal W = ⌈1 + 2a⌉\nSequence bits: GBN ≥ log₂(W+1), SR ≥ log₂(2W)",
    trapWarning: "For Selective Repeat, max window size W_max = 2^(k-1); for Go-Back-N, W_max = 2^k - 1!",
    microExample: "T_t=8ms, T_p=20ms ⇒ RTT=40ms ⇒ η = 8/48 = 16.67%.",
  },
  {
    id: "fm-cn-3",
    subject: "CN",
    topic: "TCP Congestion Control (Tahoe / Reno) & Flow Control",
    formula: "Effective Window = min(cwnd, rwnd)\nSlow Start: cwnd doubles every RTT (exponential)\nCongestion Avoidance (cwnd ≥ ssthresh): cwnd += 1 MSS per RTT\n3 Dup ACKs (Reno): ssthresh = cwnd/2, cwnd = ssthresh + 3 MSS\nTimeout: ssthresh = cwnd/2, cwnd = 1 MSS",
    trapWarning: "Watch whether question asks about cwnd in BYTES or MSS segments, and whether ssthresh floor rounds down!",
    microExample: "cwnd=32 KB, 3 dup ACKs ⇒ ssthresh=16 KB, Reno fast recovery starts at 16 KB (+3 MSS).",
  },
  {
    id: "fm-cn-4",
    subject: "CN",
    topic: "IPv4 Fragmentation & Offset Calculation",
    formula: "Max payload per fragment = ⌊(MTU - IP_Header) / 8⌋ × 8 (MUST be multiple of 8!)\nFragment Offset = (Byte start of payload) / 8\nMF bit = 1 for all fragments except the last (MF = 0).",
    trapWarning: "Always subtract the 20-byte IP header from MTU BEFORE rounding payload down to a multiple of 8!",
    microExample: "MTU=500, Header=20 ⇒ max payload = ⌊480/8⌋×8 = 480B; Fragment 2 offset = 480/8 = 60.",
  },

  // ==================== DSA ====================
  {
    id: "fm-dsa-1",
    subject: "DSA",
    topic: "Master Theorem & Extended Case 2",
    formula: "T(n) = a·T(n/b) + f(n),  c_crit = log_b(a)\n1) f(n) = O(n^(c_crit - ε)) ⇒ Θ(n^c_crit)\n2) f(n) = Θ(n^c_crit · log^k n) ⇒ Θ(n^c_crit · log^(k+1) n)\n3) f(n) = Ω(n^(c_crit + ε)) + regularity ⇒ Θ(f(n))",
    trapWarning: "Gap in Case 1 & 3 MUST be polynomial (n^ε), not just log factor (use Extended Case 2 for log factors!).",
    microExample: "T(n) = 4T(n/2) + n² log n ⇒ n^(log₂4)=n², k=1 ⇒ Θ(n² log² n).",
  },
  {
    id: "fm-dsa-2",
    subject: "DSA",
    topic: "Trees, BSTs, AVL & Heaps",
    formula: "Full binary tree: Internal nodes I = Leaves L - 1; Total = 2L - 1\nAVL min nodes: N(h) = N(h-1) + N(h-2) + 1 (N(0)=1, N(1)=2)\nBuild-Heap time = Θ(n); Heapify = O(log n)\nCatalan (unlabeled binary trees / BSTs with n keys): Cₙ = C(2n,n)/(n+1)",
    trapWarning: "Build-Heap is O(n), NOT O(n log n); finding min in a max-heap takes Θ(n) (check all ⌈n/2⌉ leaves).",
    microExample: "20 leaf nodes in full binary tree ⇒ 19 internal ⇒ 39 total nodes.",
  },
  {
    id: "fm-dsa-3",
    subject: "DSA",
    topic: "Graph Traversals, Shortest Paths & MST",
    formula: "Dijkstra: O((V+E) log V) — fails with negative edges!\nBellman-Ford: O(VE) — detects negative cycles.\nPrim/Kruskal MST: Distinct edge weights ⇒ UNIQUE MST.\nDFS edge types: Undirected has ONLY Tree & Back edges (no Cross/Forward).",
    trapWarning: "Adding +k to every edge can change the shortest path (paths with fewer edges benefit less), though adding +k does NOT change MST!",
    microExample: "Adding +10 to all edges keeps MST identical, but may change Dijkstra's shortest path.",
  },

  // ==================== DLD ====================
  {
    id: "fm-dld-1",
    subject: "DLD",
    topic: "IEEE 754 Single Precision & 2's Complement",
    formula: "32-bit IEEE 754: 1 Sign | 8 Exponent (bias 127) | 23 Mantissa\nNormalized value = (-1)^S × (1.M)₂ × 2^(E - 127)\nn-bit 2's complement range: [-2^(n-1), 2^(n-1) - 1]",
    trapWarning: "Signed overflow occurs iff Carry_in(MSB) ≠ Carry_out(MSB), i.e., adding two same-sign numbers produces opposite sign.",
    microExample: "0xC1200000 ⇒ S=1, E=130-127=3, M=.01₂ ⇒ -1.25 × 8 = -10.0.",
  },
  {
    id: "fm-dld-2",
    subject: "DLD",
    topic: "Counters, Flip-Flops & K-Maps",
    formula: "Mod-N counter needs ⌈log₂ N⌉ flip-flops.\nRipple (asynchronous) counter max clock: f_max = 1 / (n · t_pd_FF)\nBoolean consensus: XY + X'Z + YZ = XY + X'Z",
    trapWarning: "Essential prime implicant MUST cover at least one minterm NOT covered by any other prime implicant.",
    microExample: "Mod-19 counter ⇒ ⌈log₂ 19⌉ = 5 flip-flops.",
  },

  // ==================== OS ====================
  {
    id: "fm-os-1",
    subject: "OS",
    topic: "Virtual Memory, Multi-level Paging & TLB",
    formula: "Pages = 2^(VAS_bits) / Page_Size ; Frames = 2^(PAS_bits) / Page_Size\nSingle Page Table Size = Pages × PTE_size\nTLB EAT (m-level paging) = h(t_TLB + t_mem) + (1 - h)(t_TLB + (m + 1)t_mem)",
    trapWarning: "Remember a hit needs 1 memory access (data), while a miss in m-level paging needs m page-table walks + 1 data access!",
    microExample: "32-bit VA, 4KB page, 4B PTE ⇒ 2²⁰ × 4B = 4 MB page table.",
  },
  {
    id: "fm-os-2",
    subject: "OS",
    topic: "Deadlocks, fork() & Semaphores",
    formula: "Min resources for deadlock freedom (P procs, max K each) = P(K - 1) + 1\nn sequential fork() calls ⇒ 2ⁿ total processes (2ⁿ - 1 new children)\nCounting semaphore final value = S_init - #P(wait) + #V(signal)",
    trapWarning: "When fork() is combined with logical && or || short-circuiting, trace parent (returns child PID > 0) vs child (returns 0) carefully!",
    microExample: "4 procs, max 3 units each ⇒ 4(2) + 1 = 9 units.",
  },

  // ==================== DBMS ====================
  {
    id: "fm-dbms-1",
    subject: "DBMS",
    topic: "Normalization (2NF / 3NF / BCNF) & Candidate Keys",
    formula: "For X → Y (non-trivial): 2NF: no partial dep on prime attr; 3NF: X is superkey OR Y is prime attr; BCNF: X is superkey.\nLossless join R₁, R₂: (R₁ ∩ R₂) → R₁ OR (R₁ ∩ R₂) → R₂.",
    trapWarning: "Every binary relation (2 attributes) is ALWAYS in BCNF! BCNF is always lossless-join, NOT always dependency-preserving.",
    microExample: "R(A,B,C,D), {A→B,B→C,C→D,D→A}: all attributes are candidate keys ⇒ BCNF.",
  },
  {
    id: "fm-dbms-2",
    subject: "DBMS",
    topic: "B+ Tree Node Order & Serializability",
    formula: "Internal node order p: p·P_block + (p - 1)·K ≤ B\nLeaf node max records/keys q: q·(K + P_rec) + P_block ≤ B\nConflict serializable ⇔ Precedence graph is acyclic (DAG).",
    trapWarning: "A leaf node in a B+ tree also holds 1 sibling block pointer P_block in addition to q (key, record-pointer) pairs!",
    microExample: "B=1024, K=12, P_block=8 ⇒ 8p + 12(p-1) ≤ 1024 ⇒ 20p ≤ 1036 ⇒ p = 51.",
  },

  // ==================== TOC ====================
  {
    id: "fm-toc-1",
    subject: "TOC",
    topic: "Closure Properties & Chomsky Hierarchy",
    formula: "Regular: Closed under ALL (∪, ∩, ', ·, *, rev, h, h⁻¹)\nDCFL: Closed under Complement & Inverse Homomorphism; NOT ∪, ∩, ·, *\nCFL: Closed under ∪, ·, *, h, h⁻¹; NOT ∩ or Complement\nRE: Closed under ∪, ∩, ·, *; NOT Complement",
    trapWarning: "CFL ∩ Regular is ALWAYS CFL! (Regular ∩ Anything keeps the class of Anything.)",
    microExample: "L₁ (CFL) ∩ L₂ (Regular) is always Context-Free.",
  },
  {
    id: "fm-toc-2",
    subject: "TOC",
    topic: "Decidability & Rice's Theorem",
    formula: "Rice's Theorem: Every non-trivial semantic property of L(M) for a TM is UNDECIDABLE.\nDecidable for DFA: Emptiness, Finiteness, Equivalence, Membership.\nDecidable for CFG: Emptiness, Membership; Undecidable for CFG: Equivalence, Ambiguity, L(G)=Σ*.",
    trapWarning: "Bounded-step problems (e.g., 'Does TM halt within 100 steps on ε?') ARE decidable (syntactic/bounded)!",
    microExample: "Checking if L(M) is regular is undecidable by Rice's theorem.",
  },

  // ==================== CD ====================
  {
    id: "fm-cd-1",
    subject: "CD",
    topic: "LL(1), LR(0)/SLR(1)/LALR(1)/CLR(1) & SDT",
    formula: "Parser power: LR(0) ⊂ SLR(1) ⊂ LALR(1) ⊂ CLR(1) ; LL(1) ⊂ CLR(1)\nS-attributed SDT (synthesized only) ⇒ single bottom-up pass\nL-attributed SDT (synthesized + left-sibling inherited) ⇒ single top-down (depth-first) pass",
    trapWarning: "Every LL(1) grammar is unambiguous, and left-recursive grammars can NEVER be LL(1)!",
    microExample: "S → aAb | c, A → d | ε ⇒ FOLLOW(A) = {b}.",
  },

  // ==================== GA ====================
  {
    id: "fm-ga-1",
    subject: "GA",
    topic: "Quantitative Shortcuts (Clocks, Work, Speed, %)",
    formula: "Clock angle at H:M = |30H - 5.5M| (smaller = min(θ, 360 - θ))\nNet % change (a% then b%) = a + b + (ab)/100\nRelative speed: Opposite = v₁ + v₂ ; Same dir = |v₁ - v₂|\nAverage speed (equal dist) = 2v₁v₂ / (v₁ + v₂)",
    trapWarning: "Average speed over equal distances is Harmonic Mean 2v₁v₂/(v₁+v₂), NOT Arithmetic Mean (v₁+v₂)/2!",
    microExample: "At 3:40 ⇒ |30(3) - 5.5(40)| = |90 - 220| = 130°.",
  },
];
