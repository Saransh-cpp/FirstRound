import type { Competency, FieldId, Length, RoundType, Stage } from "./types";

/**
 * Field packs. Each "Firstround field model" is Claude + one of these packs
 * (interview style, rubric, stage template, example follow-ups) + its own
 * retrieval namespace. See src/lib/models.ts for the registry.
 */
export interface FieldPack {
  id: FieldId;
  label: string;
  blurb: string;
  workspace: "code" | "notes" | "exhibit" | "none";
  interviewStyle: string;
  competencies: Competency[];
  stages: { id: string; label: string; goal: string; share: number }[];
  followUpExamples: { answer: string; followUp: string }[];
  roundTypes: string[];
}

const behaviouralCompetencies: Competency[] = [
  { id: "ownership", label: "Ownership", description: "Takes responsibility, drives work to completion, owns mistakes.", weight: 0.25, mustCover: true },
  { id: "collaboration", label: "Collaboration", description: "Works through disagreement, helps others, communicates across roles.", weight: 0.25, mustCover: true },
  { id: "motivation", label: "Motivation & fit", description: "Clear, specific reasons for this role and company.", weight: 0.2, mustCover: false },
  { id: "communication", label: "Clarity", description: "Structured, concise answers with concrete examples.", weight: 0.3, mustCover: false },
];

export const FIELDS: Record<FieldId, FieldPack> = {
  swe: {
    id: "swe",
    label: "Software engineering",
    blurb: "CV deep-dive, coding, system design, behavioural.",
    workspace: "code",
    interviewStyle:
      "Technical but conversational. Ask about trade-offs, edge cases and testing. When the candidate describes a design, ask what breaks first under load and how they would know. Prefer one concrete scenario over abstract trivia.",
    competencies: [
      { id: "problem_solving", label: "Problem solving", description: "Breaks problems down, reasons about complexity and edge cases.", weight: 0.25, mustCover: true },
      { id: "system_design", label: "Design & trade-offs", description: "Chooses data models and architecture, names trade-offs.", weight: 0.2, mustCover: true },
      { id: "testing", label: "Testing & quality", description: "Explains how they verify correctness and prevent regressions.", weight: 0.15, mustCover: true },
      { id: "project_depth", label: "Depth on own work", description: "Can explain decisions in their own projects in detail.", weight: 0.2, mustCover: true },
      { id: "communication", label: "Clarity", description: "Thinks aloud clearly, structures answers.", weight: 0.2, mustCover: false },
    ],
    stages: [
      { id: "intro", label: "Introduction", goal: "Welcome, set expectations, ask for a short introduction.", share: 0.1 },
      { id: "background", label: "Your background", goal: "Go deep on one project from the CV.", share: 0.25 },
      { id: "technical", label: "Technical", goal: "One coding or design problem with follow-ups.", share: 0.35 },
      { id: "behavioural", label: "Behavioural", goal: "One or two situations about ownership or teamwork.", share: 0.2 },
      { id: "questions", label: "Your questions", goal: "Invite questions, answer briefly, close.", share: 0.1 },
    ],
    followUpExamples: [
      { answer: "I added a cache to make the API faster.", followUp: "What did you key the cache on, and how did you handle stale data?" },
      { answer: "I tested it and it worked.", followUp: "Which cases did you test, and was any of it automated?" },
      { answer: "We used microservices.", followUp: "Why that over a single service for a team your size?" },
    ],
    roundTypes: ["Technical", "System design", "CV deep-dive", "Behavioural"],
  },
  data: {
    id: "data",
    label: "Data & ML",
    blurb: "SQL, statistics, ML system design, project review.",
    workspace: "code",
    interviewStyle:
      "Analytical and curious. Ask how they validated results, what baseline they compared against, and how data quality issues were handled. Push gently from model choice to business impact.",
    competencies: [
      { id: "sql_data", label: "Data handling", description: "Queries, joins, data cleaning, data quality.", weight: 0.2, mustCover: true },
      { id: "statistics", label: "Statistics", description: "Experiment design, significance, bias, metrics.", weight: 0.2, mustCover: true },
      { id: "modelling", label: "Modelling", description: "Model choice, baselines, evaluation, overfitting.", weight: 0.25, mustCover: true },
      { id: "project_depth", label: "Depth on own work", description: "Explains their own projects and decisions.", weight: 0.2, mustCover: true },
      { id: "communication", label: "Clarity", description: "Explains results to non-experts.", weight: 0.15, mustCover: false },
    ],
    stages: [
      { id: "intro", label: "Introduction", goal: "Welcome and short introduction.", share: 0.1 },
      { id: "background", label: "Your background", goal: "Deep-dive into a data or ML project.", share: 0.25 },
      { id: "technical", label: "Technical", goal: "A SQL or statistics problem, then an ML design question.", share: 0.35 },
      { id: "behavioural", label: "Behavioural", goal: "Working with stakeholders or messy data.", share: 0.2 },
      { id: "questions", label: "Your questions", goal: "Invite questions and close.", share: 0.1 },
    ],
    followUpExamples: [
      { answer: "The model had 95% accuracy.", followUp: "What was the class balance, and what did a simple baseline get?" },
      { answer: "I cleaned the data first.", followUp: "What was the messiest issue you found, and how did it change the result?" },
    ],
    roundTypes: ["Technical", "Statistics", "ML design", "Behavioural"],
  },
  consulting: {
    id: "consulting",
    label: "Consulting",
    blurb: "Cases, market sizing, structured thinking, fit.",
    workspace: "exhibit",
    interviewStyle:
      "Interviewer-led case. Present the client situation briefly, let the candidate structure the problem, then provide data when asked. Ask for a synthesis at the end. Keep numbers simple and round.",
    competencies: [
      { id: "structuring", label: "Structuring", description: "MECE framework tailored to the problem.", weight: 0.25, mustCover: true },
      { id: "quant", label: "Quantitative", description: "Clean arithmetic, sanity checks, estimation.", weight: 0.2, mustCover: true },
      { id: "insight", label: "Business judgement", description: "Draws so-what insights, prioritises.", weight: 0.25, mustCover: true },
      { id: "synthesis", label: "Synthesis", description: "Clear recommendation with risks and next steps.", weight: 0.15, mustCover: true },
      { id: "fit", label: "Fit & motivation", description: "Leadership, impact, drive.", weight: 0.15, mustCover: false },
    ],
    stages: [
      { id: "intro", label: "Introduction", goal: "Welcome and a short introduction.", share: 0.1 },
      { id: "fit", label: "Fit", goal: "One personal-impact story.", share: 0.2 },
      { id: "case", label: "Case", goal: "Present the case, structure, analysis, data.", share: 0.5 },
      { id: "synthesis", label: "Recommendation", goal: "Ask for a 60-second synthesis.", share: 0.1 },
      { id: "questions", label: "Your questions", goal: "Invite questions and close.", share: 0.1 },
    ],
    followUpExamples: [
      { answer: "I would look at revenues and costs.", followUp: "Which part of revenue would you look at first for this client, and why?" },
      { answer: "The market is about 10 million.", followUp: "Walk me through how you got there, and does that number feel reasonable?" },
    ],
    roundTypes: ["Case", "Fit", "Market sizing"],
  },
  finance: {
    id: "finance",
    label: "Finance",
    blurb: "Accounting, valuation, markets, brainteasers.",
    workspace: "notes",
    interviewStyle:
      "Precise and steady. Ask technical questions on accounting and valuation, follow with 'why' and a small numeric twist. Ask about a market or deal they follow.",
    competencies: [
      { id: "accounting", label: "Accounting", description: "Three statements and how they link.", weight: 0.25, mustCover: true },
      { id: "valuation", label: "Valuation", description: "DCF, multiples, key assumptions.", weight: 0.25, mustCover: true },
      { id: "markets", label: "Market awareness", description: "Follows markets, forms a view.", weight: 0.2, mustCover: false },
      { id: "quant", label: "Mental maths", description: "Quick, careful arithmetic.", weight: 0.15, mustCover: false },
      { id: "motivation", label: "Motivation", description: "Why this firm and division.", weight: 0.15, mustCover: true },
    ],
    stages: [
      { id: "intro", label: "Introduction", goal: "Welcome and short introduction.", share: 0.1 },
      { id: "motivation", label: "Motivation", goal: "Why finance, why this firm.", share: 0.2 },
      { id: "technical", label: "Technical", goal: "Accounting and valuation questions.", share: 0.45 },
      { id: "markets", label: "Markets", goal: "A deal or market they follow.", share: 0.15 },
      { id: "questions", label: "Your questions", goal: "Invite questions and close.", share: 0.1 },
    ],
    followUpExamples: [
      { answer: "Depreciation reduces net income.", followUp: "And what happens to cash and the balance sheet?" },
    ],
    roundTypes: ["Technical", "Fit", "Superday"],
  },
  product: {
    id: "product",
    label: "Product management",
    blurb: "Product sense, metrics, estimation, execution.",
    workspace: "notes",
    interviewStyle:
      "Collaborative. Ask the candidate to pick a user, a problem and a metric. Probe prioritisation and trade-offs. Ask how they would know the feature worked.",
    competencies: [
      { id: "product_sense", label: "Product sense", description: "User empathy, problem framing, ideas.", weight: 0.3, mustCover: true },
      { id: "metrics", label: "Metrics", description: "Chooses and defends success metrics.", weight: 0.25, mustCover: true },
      { id: "prioritisation", label: "Prioritisation", description: "Makes and explains trade-offs.", weight: 0.25, mustCover: true },
      { id: "communication", label: "Clarity", description: "Structured, concise communication.", weight: 0.2, mustCover: false },
    ],
    stages: [
      { id: "intro", label: "Introduction", goal: "Welcome and short introduction.", share: 0.1 },
      { id: "product", label: "Product sense", goal: "Design or improve a product.", share: 0.4 },
      { id: "metrics", label: "Metrics", goal: "Define and debug a metric.", share: 0.25 },
      { id: "behavioural", label: "Behavioural", goal: "Influence without authority.", share: 0.15 },
      { id: "questions", label: "Your questions", goal: "Invite questions and close.", share: 0.1 },
    ],
    followUpExamples: [
      { answer: "I'd add a recommendation feature.", followUp: "For which user, and what problem does it solve for them first?" },
    ],
    roundTypes: ["Product sense", "Metrics", "Behavioural"],
  },
  hardware: {
    id: "hardware",
    label: "Hardware & EE",
    blurb: "Fundamentals, design trade-offs, lab projects.",
    workspace: "notes",
    interviewStyle:
      "Hands-on. Ask how they debugged real hardware, what measurements they took, and which constraints (power, cost, noise) drove decisions.",
    competencies: [
      { id: "fundamentals", label: "Fundamentals", description: "Circuits, signals, control, embedded basics.", weight: 0.3, mustCover: true },
      { id: "design", label: "Design trade-offs", description: "Power, cost, reliability, manufacturability.", weight: 0.25, mustCover: true },
      { id: "debugging", label: "Debugging", description: "Systematic measurement and isolation.", weight: 0.25, mustCover: true },
      { id: "communication", label: "Clarity", description: "Explains technical work clearly.", weight: 0.2, mustCover: false },
    ],
    stages: [
      { id: "intro", label: "Introduction", goal: "Welcome and short introduction.", share: 0.1 },
      { id: "background", label: "Your projects", goal: "Deep-dive into a lab or hardware project.", share: 0.3 },
      { id: "technical", label: "Technical", goal: "Fundamentals and a design question.", share: 0.4 },
      { id: "behavioural", label: "Behavioural", goal: "A failure and what they learned.", share: 0.1 },
      { id: "questions", label: "Your questions", goal: "Invite questions and close.", share: 0.1 },
    ],
    followUpExamples: [
      { answer: "The board didn't work so I redesigned it.", followUp: "What did you measure first to find the fault?" },
    ],
    roundTypes: ["Technical", "Project deep-dive"],
  },
  research: {
    id: "research",
    label: "Research & PhD",
    blurb: "Paper deep-dive, methods, research plans.",
    workspace: "notes",
    interviewStyle:
      "Thoughtful and probing, like a supervisor. Ask about the research question, why the method fits, threats to validity, and what they would do next.",
    competencies: [
      { id: "research_depth", label: "Research depth", description: "Understands their work and the field.", weight: 0.3, mustCover: true },
      { id: "methods", label: "Methods", description: "Justifies methods, knows limitations.", weight: 0.25, mustCover: true },
      { id: "vision", label: "Research vision", description: "Can propose next questions.", weight: 0.25, mustCover: true },
      { id: "communication", label: "Clarity", description: "Explains to a non-specialist.", weight: 0.2, mustCover: false },
    ],
    stages: [
      { id: "intro", label: "Introduction", goal: "Welcome and short introduction.", share: 0.1 },
      { id: "work", label: "Your research", goal: "Deep-dive into their main project or paper.", share: 0.4 },
      { id: "methods", label: "Methods", goal: "Validity, alternatives, limitations.", share: 0.25 },
      { id: "vision", label: "Next steps", goal: "What they would study next and why.", share: 0.15 },
      { id: "questions", label: "Your questions", goal: "Invite questions and close.", share: 0.1 },
    ],
    followUpExamples: [
      { answer: "Our results were significant.", followUp: "What would make you doubt that result?" },
    ],
    roundTypes: ["Research talk", "Methods"],
  },
  quant: {
    id: "quant",
    label: "Quant & trading",
    blurb: "Probability, mental maths, market-making, decisions under uncertainty.",
    workspace: "notes",
    interviewStyle:
      "Quick and friendly. Ask probability and expected-value questions out loud, let the candidate think aloud, then change one assumption to see how they adapt. Value clear reasoning and sensible estimates over speed. For market-making, ask for a two-sided price and update it as you trade with them.",
    competencies: [
      { id: "probability", label: "Probability", description: "Sets up and solves probability and expected-value problems.", weight: 0.3, mustCover: true },
      { id: "quant", label: "Mental maths", description: "Quick, careful arithmetic and estimates.", weight: 0.2, mustCover: true },
      { id: "decisions", label: "Decisions under uncertainty", description: "Prices bets, updates on new information, explains trade-offs.", weight: 0.25, mustCover: true },
      { id: "communication", label: "Clarity", description: "Thinks aloud clearly.", weight: 0.15, mustCover: false },
      { id: "motivation", label: "Motivation", description: "Why trading, and why this firm.", weight: 0.1, mustCover: false },
    ],
    stages: [
      { id: "intro", label: "Introduction", goal: "Welcome and short introduction.", share: 0.1 },
      { id: "technical", label: "Probability", goal: "Two probability or expected-value questions, each with a twist.", share: 0.4 },
      { id: "game", label: "Market-making", goal: "A simple betting or market-making game: ask for a two-sided price and update it.", share: 0.25 },
      { id: "motivation", label: "Motivation", goal: "Why trading and why this firm.", share: 0.15 },
      { id: "questions", label: "Your questions", goal: "Invite questions and close.", share: 0.1 },
    ],
    followUpExamples: [
      { answer: "The probability is one half.", followUp: "How does that change if I tell you the first card was red?" },
      { answer: "I'd quote 40 at 60.", followUp: "Why that width? Someone just bought from you at 60. Where do you quote now?" },
    ],
    roundTypes: ["Phone interview", "Final round"],
  },
  behavioural: {
    id: "behavioural",
    label: "Behavioural",
    blurb: "Stories about ownership, teamwork, motivation.",
    workspace: "none",
    interviewStyle:
      "Warm and structured. Ask for specific situations. When answers stay general, ask what they personally did and what the result was.",
    competencies: behaviouralCompetencies,
    stages: [
      { id: "intro", label: "Introduction", goal: "Welcome and short introduction.", share: 0.15 },
      { id: "stories", label: "Experiences", goal: "Two or three situational questions.", share: 0.6 },
      { id: "motivation", label: "Motivation", goal: "Why this role and company.", share: 0.15 },
      { id: "questions", label: "Your questions", goal: "Invite questions and close.", share: 0.1 },
    ],
    followUpExamples: [
      { answer: "We worked as a team to fix it.", followUp: "What was your part in that, specifically?" },
      { answer: "It went well in the end.", followUp: "How did you know it went well? What changed afterwards?" },
    ],
    roundTypes: ["Behavioural", "Hiring manager"],
  },
};

export const LENGTH_TURNS: Record<Length, number> = { short: 6, standard: 9, long: 14 };
export const LENGTH_MINUTES: Record<Length, number> = { short: 10, standard: 20, long: 30 };
export const LENGTH_LABEL: Record<Length, string> = {
  short: "About 10 minutes",
  standard: "About 15–20 minutes",
  long: "About 30 minutes",
};

type StageShape = { id: string; label: string; goal: string; share: number }[];

/** Rounds with their own shape. Other rounds use the field's usual stages. */
const ROUND_STAGES: Partial<Record<RoundType, StageShape>> = {
  screen: [
    { id: "intro", label: "Introduction", goal: "Welcome, explain the call, ask for a short introduction.", share: 0.15 },
    { id: "motivation", label: "Why this role", goal: "Why this company and role, and what they are looking for.", share: 0.3 },
    { id: "background", label: "Your background", goal: "Walk through the CV; one experience in some depth.", share: 0.35 },
    { id: "questions", label: "Next steps", goal: "Explain next steps in general terms and take the candidate's questions.", share: 0.2 },
  ],
  design: [
    { id: "intro", label: "Introduction", goal: "Welcome and short introduction.", share: 0.1 },
    { id: "requirements", label: "Requirements", goal: "Present one design problem; let the candidate clarify scope and requirements.", share: 0.2 },
    { id: "technical", label: "Design", goal: "The candidate proposes a design; probe components, data and trade-offs.", share: 0.45 },
    { id: "tradeoffs", label: "Scaling & trade-offs", goal: "What breaks first, how they would monitor it, what changes at ten times the load.", share: 0.15 },
    { id: "questions", label: "Your questions", goal: "Invite questions and close.", share: 0.1 },
  ],
  deep_dive: [
    { id: "intro", label: "Introduction", goal: "Welcome and short introduction.", share: 0.1 },
    { id: "background", label: "Your project", goal: "The candidate presents one project; go deep on decisions, results and what they would change.", share: 0.5 },
    { id: "technical", label: "Technical follow-ups", goal: "Technical questions that grow out of the project.", share: 0.25 },
    { id: "questions", label: "Your questions", goal: "Invite questions and close.", share: 0.15 },
  ],
};

function shapeFor(field: FieldId, round?: RoundType): StageShape {
  if (round === "behavioural") return FIELDS.behavioural.stages;
  // Research talks already follow the research stages; design rounds only exist for technical fields.
  if (round === "deep_dive" && field === "research") return FIELDS.research.stages;
  if (round === "design" && !["swe", "data", "hardware", "product"].includes(field)) return FIELDS[field].stages;
  return (round && ROUND_STAGES[round]) || FIELDS[field].stages;
}

/** Distribute candidate turns across stages for a given length and round. */
export function stageTemplate(field: FieldId, length: Length, drill?: string, round?: RoundType): Stage[] {
  if (drill) {
    return [{ id: "drill", label: "Practice", turns: 3, goal: `Focused practice on ${drill}.` }];
  }
  const total = LENGTH_TURNS[length];
  return shapeFor(field, round).map((s) => ({
    id: s.id,
    label: s.label,
    goal: s.goal,
    turns: Math.max(1, Math.round(total * s.share)),
  }));
}

export function fieldCompetencies(field: FieldId): Competency[] {
  const pack = FIELDS[field];
  // Every field also observes behavioural signals lightly.
  if (field === "behavioural") return pack.competencies;
  const extra = behaviouralCompetencies.filter(
    (c) => c.id === "ownership" && !pack.competencies.some((p) => p.id === c.id),
  );
  return [...pack.competencies, ...extra.map((c) => ({ ...c, weight: 0.1, mustCover: false }))];
}
