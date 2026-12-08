import { FORM_RULES, type AssessItem, type AssessItemResult, type AssessLevel, type AssessResult, type AssessSlot, type AssessState, type FormRule, type Interview, type JobFamily } from "./types";

/**
 * The assessment's rules, in one place: the items, what each must contain, when a follow-up is asked, and how
 * answers become a score.
 * The numbers follow the team's criteria document and are proposals until they are calibrated on real interviews.
 */

export const ASSESS_MINUTES = 15;

/**
 * Follow-ups are rare (user's decision, 8 Dec 2026: the interview was too long). A part has this many at most,
 * asked only where an answer left out something that matters (see nextMove in assess-brain.ts)…
 */
export const FOLLOW_UPS: Record<1 | 2 | 3, number> = { 1: 0, 2: 1, 3: 1 };
/** …and, in any part, an answer of fewer words than this gets one "tell me a bit more", this many times per interview at most. */
export const THIN_WORDS = 20;
export const THIN_PROBES = 2;

/** A question's score: this share is content (the expected elements), the rest is form (the rules for every answer). */
export const CONTENT_SHARE = 0.6;
/** The overall score: motivation, technical, behavioural. */
export const PART_WEIGHT: Record<1 | 2 | 3, number> = { 1: 0.3, 2: 0.4, 3: 0.3 };
/** Points for an element by the answer it came in: the first, after the follow-up (and, before 8 Dec 2026, after a pointed hint). */
export const RUNG_POINTS = [3, 2, 1] as const;

export const PARTS: { part: 1 | 2 | 3; id: string; label: string }[] = [
  { part: 1, id: "p1", label: "Motivation" },
  { part: 2, id: "p2", label: "Technical" },
  { part: 3, id: "p3", label: "Behavioural" },
];

export const ASSESS_LEVELS: { id: AssessLevel; from: number; label: string; style: 0 | 1 | 2 | 3 }[] = [
  { id: "strong", from: 80, label: "Strong", style: 3 },
  { id: "ready", from: 60, label: "Ready for most first rounds", style: 2 },
  { id: "getting_there", from: 40, label: "Getting there", style: 1 },
  { id: "not_ready", from: 0, label: "Not ready yet", style: 0 },
];

export const levelFor = (score: number) => ASSESS_LEVELS.find((l) => score >= l.from) ?? ASSESS_LEVELS[ASSESS_LEVELS.length - 1];

export const RULES: Record<FormRule, { label: string; looksFor: string }> = {
  answers: { label: "Answers the question", looksFor: "The first two sentences address what was asked." },
  structure: { label: "Structure", looksFor: "A beginning, a middle and an end; the listener never has to ask what happened." },
  specific: { label: "Specific", looksFor: "A concrete example, a number or a name; “I” for your own part, not only “we”." },
  length: { label: "Length", looksFor: "45 to 120 seconds; under 20 seconds is too thin, over 3 minutes is rambling." },
  linked: { label: "Linked to this job", looksFor: "At least one tie to a requirement of the job ad." },
  consistent: { label: "Consistent", looksFor: "Matches your CV and your other answers." },
};

export const RUNG_LABEL = ["Unprompted", "After a follow-up", "After a hint"] as const;

/** What each slot asks (the order is PLAN_SLOTS). `elements` are the templates the planner makes specific to the job and the CV. */
export const SLOTS: Record<AssessSlot, { part: 1 | 2 | 3; kind: "question" | "exercise"; label: string; ask: string; elements: string[] }> = {
  story: {
    part: 1,
    kind: "question",
    label: "Your story",
    ask: "Ask the candidate to walk you through their background and what brings them to this role.",
    elements: ["A short arc: past, present, why this role next", "Consistent with the CV (names a real study or experience from it)", "Ends on this job, not on the past"],
  },
  why_job: {
    part: 1,
    kind: "question",
    label: "Why this job",
    ask: "Ask why they want this role.",
    elements: ["Names at least two real requirements or tasks of the ad", "Ties them to something they have done", "Says what they want to learn in the role"],
  },
  why_company: {
    part: 1,
    kind: "question",
    label: "Why this company",
    ask: "Ask why this company and not another one.",
    elements: ["One specific fact about the company beyond the ad (product, market, recent news)", "Why that matters to them"],
  },
  why_industry: {
    part: 1,
    kind: "question",
    label: "Why this industry",
    ask: "Ask what they find interesting about this industry right now.",
    elements: ["A current trend or problem of the industry", "Their own view on it"],
  },
  approach: {
    part: 2,
    kind: "question",
    label: "How you would tackle it",
    ask: "Medium difficulty. Take one real task from the ad and ask how they would tackle it.",
    elements: ["Clarifies the goal before solving", "Breaks the work into steps", "Names a method or tool and why", "States one risk or trade-off", "Says how they would check the result"],
  },
  project: {
    part: 2,
    kind: "question",
    label: "A project from your CV",
    ask: "The warm-up. Pick the most relevant project or experience from the CV and ask about the technical side of it.",
    elements: ["Their own contribution", "One technical decision and its reason", "A result with a number", "What they would do differently"],
  },
  tradeoff: {
    part: 2,
    kind: "question",
    label: "A choice to make",
    ask: "Medium difficulty. A realistic situation from this job where two methods, tools or options are possible; ask which one they would choose and why.",
    elements: ["Says what the choice depends on", "Compares the two options on that", "Makes a clear choice", "Says when the other option would be the better one"],
  },
  exercise: {
    part: 2,
    kind: "exercise",
    label: "Exercise",
    ask: "The hardest one. A small exercise for the job family, solvable aloud in about two minutes with no screen. State the problem completely in at most three spoken sentences.",
    elements: ["Restates the problem", "States assumptions aloud", "Reasons step by step", "Reaches an answer or a clear next step", "Checks that the answer is plausible"],
  },
  behav_1: { part: 3, kind: "question", label: "Past situation 1", ask: "", elements: [] },
  behav_2: { part: 3, kind: "question", label: "Past situation 2", ask: "", elements: [] },
  behav_3: { part: 3, kind: "question", label: "Past situation 3", ask: "", elements: [] },
};

/** Every behavioural answer is scored on these five; each theme adds one. */
export const BEHAVIOURAL_ELEMENTS = ["The situation, in two sentences at most", "Their own task", "What they did, in “I”", "A result that can be checked", "What they learned"];

export const THEMES: Record<string, { label: string; ask: string; extra: string }> = {
  disagreement: { label: "A disagreement", ask: "a time they disagreed with a colleague, a teammate or a supervisor", extra: "Describes the other person's view fairly" },
  failure: { label: "A failure", ask: "a time something they were responsible for went wrong", extra: "Owns the mistake without blaming others or circumstances" },
  lead: { label: "Taking the lead", ask: "a time they took the lead without being in charge", extra: "Shows how they got others to follow without authority" },
  pressure: { label: "Under pressure", ask: "a time they had too much to do and too little time", extra: "Says what they dropped or postponed, and why" },
  feedback: { label: "Hard feedback", ask: "a time they received criticism that was hard to hear", extra: "Says what they changed afterwards" },
};

export const FAMILIES: Record<JobFamily, { label: string; exercise: string; extra: string[] }> = {
  software: {
    label: "Software and data",
    exercise: "Talk through a small problem: a bug to find, a query to design, or a system to sketch",
    extra: ["Names edge cases", "Says how they would test it"],
  },
  business: {
    label: "Business, consulting, product",
    exercise: "An estimate or a mini case (“how many…”, “should we launch…”)",
    extra: ["Splits the problem into parts that do not overlap", "Gives a recommendation first, then the reasons"],
  },
  research: {
    label: "Research and engineering",
    exercise: "Design an experiment, or explain why a result went wrong",
    extra: ["States a hypothesis", "Names what they would control or measure"],
  },
  sales: {
    label: "Sales, marketing, customer roles",
    exercise: "Pitch a product to the interviewer, or answer an objection",
    extra: ["Asks about the need before pitching", "Speaks of benefits, not features", "Proposes a next step"],
  },
  operations: {
    label: "Operations, finance, other",
    exercise: "Rank five tasks under a deadline and a budget",
    extra: ["Makes the criteria explicit", "Names what they give up"],
  },
};

/** What the interviewer says before the first item of a part, and before the exercise. */
export function transitionTo(next: AssessItem, prev?: AssessItem) {
  if (next.kind === "exercise") return "Now a short exercise. There's no screen, so think out loud and talk me through it.";
  if (prev && next.part !== prev.part) {
    if (next.part === 2) return "Let's move on to the technical part.";
    if (next.part === 3) return "To finish, I'd like to hear about a situation you've been in.";
  }
  return "";
}

const ACKS = ["Thanks.", "Okay.", "Understood.", "Thank you.", "All right."];
export const ack = (n: number) => ACKS[n % ACKS.length];

export const GENERIC_FOLLOW_UP = "Can you tell me a bit more about that?";

/**
 * The follow-up, word for word. The check after an answer only picks the direction, so the follow-up never names
 * what is missing and every candidate hears the same words.
 */
export const PROBES = {
  example: { when: "the answer stays general and a concrete case, number or name is missing", say: "Can you give me a concrete example?" },
  reason: { when: "a reason, a motive or a personal view is missing", say: "Why is that? Tell me a bit more about your reasons." },
  outcome: { when: "a result, an ending or a conclusion is missing", say: "And how did it turn out?" },
  own_part: { when: "what the candidate did themselves is missing", say: "What was your own part in it?" },
  reflection: { when: "a lesson, a change or a look back is missing", say: "Looking back, what do you make of it?" },
  further: { when: "steps, risks, checks or edge cases of a method are missing", say: "What else would you think about before you call it done?" },
  more: { when: "none of the others fits, or the candidate gave no answer", say: GENERIC_FOLLOW_UP },
} as const;
export type Probe = keyof typeof PROBES;

// ---------- Scoring ----------

const round1 = (n: number) => Math.round(n * 10) / 10;
const clamp3 = (n: number) => Math.max(0, Math.min(3, Math.round(Number(n) || 0)));
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

/** The length rule, from how long the first answer lasted. The exercise is meant to take about two minutes. */
export function lengthScore(seconds: number, kind: AssessItem["kind"]) {
  const [thin, low, high, long] = kind === "exercise" ? [30, 60, 180, 270] : [20, 45, 120, 180];
  if (seconds < thin || seconds > long) return 0;
  if (seconds >= low && seconds <= high) return 3;
  // Between the limits: 1 near the edge, 2 near the good range.
  const share = seconds < low ? (seconds - thin) / (low - thin) : (long - seconds) / (long - high);
  return share >= 0.5 ? 2 : 1;
}

export function lengthWhy(seconds: number, score: number, kind: AssessItem["kind"]) {
  const s = Math.round(seconds);
  const said = s >= 90 ? `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, "0")} s` : `${s} seconds`;
  const goal = kind === "exercise" ? "1 to 3 minutes" : "45 to 120 seconds";
  if (score === 3) return `Your first answer lasted ${said}, which is in the range.`;
  return `Your first answer lasted ${said}. Aim for ${goal}.`;
}

/** Seconds of an answer: measured when the room sent it, else estimated from the words at a normal speaking pace. */
export function answerSeconds(t: { text: string; durationMs?: number }) {
  if (t.durationMs && t.durationMs > 1000) return t.durationMs / 1000;
  return (t.text.split(/\s+/).filter(Boolean).length / 150) * 60;
}

export interface GradedItem {
  itemId: string;
  /** rung as the grader read it: 0, 1, 2 or -1. */
  elements: { id: string; rung: number; quote: string }[];
  form: Partial<Record<Exclude<FormRule, "length">, { score: number; quote: string; why: string }>>;
}

/** The answers the candidate gave to one item, by rung. */
export function answersOf(iv: Pick<Interview, "turns">, itemId: string) {
  return iv.turns.filter((t) => t.item === itemId && t.speaker === "candidate" && !t.aside);
}

/** One item's score from what the grader found. */
export function scoreItem(item: AssessItem, graded: GradedItem, iv: Pick<Interview, "turns">): AssessItemResult {
  const turns = iv.turns.filter((t) => t.item === item.id);
  const answers = answersOf(iv, item.id);
  // An element can't have come in an answer that was never given.
  const lastRung = Math.max(0, ...answers.map((t) => t.rung ?? 0));
  const elements = item.elements.map((e) => {
    const g = graded.elements.find((x) => x.id === e.id);
    const rung = !g || g.rung < 0 ? -1 : Math.min(Math.max(0, Math.round(g.rung)), lastRung, 2);
    return { id: e.id, rung, score: rung < 0 ? 0 : RUNG_POINTS[rung], quote: rung < 0 ? "" : (g?.quote ?? "") };
  });
  const form: AssessItemResult["form"] = {};
  for (const rule of FORM_RULES) {
    if (rule === "length") continue;
    // The exercise is not about the job ad.
    if (rule === "linked" && item.kind === "exercise") continue;
    const g = graded.form[rule];
    form[rule] = { score: clamp3(g?.score ?? 0), quote: g?.quote ?? "", why: g?.why ?? "" };
  }
  // The first answer, in as many pieces as it came (a pause, "go on", the rest).
  const first = answers.filter((t) => (t.rung ?? 0) === 0);
  const seconds = first.length ? first.reduce((sum, t) => sum + answerSeconds(t), 0) : answers[0] ? answerSeconds(answers[0]) : null;
  if (seconds !== null) {
    const score = lengthScore(seconds, item.kind);
    form.length = { score, quote: "", why: lengthWhy(seconds, score, item.kind) };
  }
  const content = mean(elements.map((e) => e.score));
  const formAvg = mean(Object.values(form).map((f) => f.score));
  return {
    itemId: item.id,
    elements,
    form,
    followUp: turns.some((t) => t.speaker === "interviewer" && t.rung === 1),
    hint: turns.some((t) => t.speaker === "interviewer" && t.rung === 2),
    seconds: seconds === null ? null : Math.round(seconds),
    content: round1(content),
    formAvg: round1(formAvg),
    score: Math.round(100 * (CONTENT_SHARE * (content / 3) + (1 - CONTENT_SHARE) * (formAvg / 3))),
  };
}

/** The whole result from the items' scores. Items the candidate never answered are left out, and the result says so. */
export function scoreAssessment(state: Pick<AssessState, "items">, items: AssessItemResult[], summaries: Partial<Record<1 | 2 | 3, string>> = {}): AssessResult {
  const partOf = (id: string) => state.items.find((i) => i.id === id)?.part;
  const parts = PARTS.map(({ part }) => {
    const own = items.filter((r) => partOf(r.itemId) === part);
    return { part, score: own.length ? Math.round(mean(own.map((r) => r.score))) : null, summary: summaries[part] ?? "" };
  });
  const scored = parts.filter((p) => p.score !== null);
  const weight = scored.reduce((s, p) => s + PART_WEIGHT[p.part], 0);
  const overall = weight ? Math.round(scored.reduce((s, p) => s + p.score! * PART_WEIGHT[p.part], 0) / weight) : 0;

  // The three rules with the lowest average, each with the answer where it showed most.
  const weakest = FORM_RULES.map((rule) => {
    const rated = items.filter((r) => r.form[rule]).sort((a, b) => a.form[rule]!.score - b.form[rule]!.score);
    // The example comes from an answer with something in it: "you said nothing" teaches nothing.
    const worst = rated.find((r) => r.content > 0 && (r.form[rule]!.quote || r.form[rule]!.why)) ?? rated.find((r) => r.form[rule]!.quote || r.form[rule]!.why) ?? rated[0];
    return rated.length && worst ? { rule, avg: round1(mean(rated.map((r) => r.form[rule]!.score))), itemId: worst.itemId, quote: worst.form[rule]!.quote, why: worst.form[rule]!.why } : null;
  })
    .filter((x): x is NonNullable<typeof x> => !!x)
    .sort((a, b) => a.avg - b.avg)
    .slice(0, 3);

  return {
    overall,
    level: levelFor(overall).id,
    parts,
    items,
    answered: items.length,
    planned: state.items.length,
    followUps: items.filter((r) => r.followUp).length,
    hints: items.filter((r) => r.hint).length,
    weakest,
  };
}
