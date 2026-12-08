export const FIELD_IDS = [
  "swe",
  "data",
  "consulting",
  "finance",
  "product",
  "hardware",
  "research",
  "quant",
  "behavioural",
] as const;
export type FieldId = (typeof FIELD_IDS)[number];

export const LEVELS = ["intern", "new_grad", "junior", "mid", "senior"] as const;
export type Level = (typeof LEVELS)[number];

export type Mode = "exam" | "coach";
export type Medium = "voice" | "text";
export type Difficulty = "gentle" | "realistic" | "challenging";
/** "free": no paid plan (the free week, or after it). "pack": bought interviews. "pro": the monthly plan. */
export type PlanTier = "free" | "pack" | "pro";

export interface ParsedCV {
  name: string;
  headline: string;
  level: Level;
  education: string[];
  skills: string[];
  projects: { name: string; detail: string }[];
  experience: { role: string; org: string; detail: string }[];
}

export interface HomeConfig {
  /** Practice interviews per week. */
  weeklyTarget: number;
  /** Competency ids the candidate wants to practise next. */
  practiceNext: string[];
  cards: { goals: boolean; week: boolean; next: boolean; recent: boolean; past: boolean };
}

export interface Background {
  source: "linkedin_pdf" | "linkedin_text" | "summary";
  summary: string;
  addedAt: string;
}

export interface Goal {
  id: string;
  createdAt: string;
  title: string;
  company: string;
  role: string;
  field?: FieldId;
  targetDate?: string;
  targetInterviews: number;
  jobAdText?: string;
  status: "active" | "achieved" | "archived";
}

export interface Profile {
  name: string;
  onboarded: boolean;
  cv?: ParsedCV;
  /** Professional background, e.g. from a LinkedIn PDF. Required with the CV before interviews. */
  background?: Background;
  home: HomeConfig;
  fields: FieldId[];
  level: Level;
  targetRoles: string[];
  companies: string[];
  language: string;
  realInterviewDate?: string;
  plan: PlanTier;
  trialEndsAt?: string;
  improveOptIn: boolean;
  settings: {
    captions: boolean;
    showTimer: boolean;
    assessorLens: boolean;
    speakingRate: number;
    /** The open-source voice that runs on the candidate's device, instead of the browser's own. */
    naturalVoice: boolean;
  };
}

/**
 * Kinds of rounds in a hiring process. "assessment" covers online tests and
 * take-home exercises: they're shown in guides so candidates know they're
 * coming, but Firstround only simulates live interviews.
 */
export type RoundType = "assessment" | "screen" | "technical" | "design" | "deep_dive" | "case" | "behavioural" | "final";

export interface Round {
  id: string;
  label: string;
  type: RoundType;
  minutes?: number;
  /** Who usually runs it, e.g. "A recruiter". */
  with?: string;
  detail: string;
  /** Field model for this round when it differs from the role's. */
  field?: FieldId;
  /** Competencies this round emphasises. */
  focus?: string[];
  /** Seeded interviewer who usually runs this round. */
  interviewer?: string;
}

/** The interview process for one exact role at a company. */
export interface RoleGuide {
  id: string;
  title: string;
  team: string;
  level: Level;
  field: FieldId;
  location?: string;
  summary: string;
  duties: string[];
  requirements: string[];
  rounds: Round[];
  topics: { name: string; share: number }[];
  reports: number;
  updated: string;
}

export interface Company {
  slug: string;
  name: string;
  location: string;
  industry: string;
  about: string;
  values: string[];
  roles: RoleGuide[];
}

/** The round an interview simulates, copied onto the interview when it's created. */
export interface InterviewRound {
  id: string;
  label: string;
  type: RoundType;
  detail: string;
  minutes?: number;
  with?: string;
  /** Position in the full process, assessments included. */
  number: number;
  total: number;
}

export type PersonaKind = "role_based" | "verified" | "general" | "senior";

/** One line of an interviewer's professional history, as on a LinkedIn profile. */
export interface CareerEntry {
  title: string;
  org: string;
  period: string;
  detail?: string;
}

export interface EducationEntry {
  school: string;
  degree: string;
  period: string;
}

export interface Persona {
  id: string;
  kind: PersonaKind;
  displayName: string;
  role: string;
  team: string;
  seniority: string;
  location: string;
  companySlug?: string;
  fields: FieldId[];
  /** Professional background shown on the profile page. */
  headline: string;
  experience: CareerEntry[];
  education: EducationEntry[];
  skills: string[];
  languages: string[];
  /** Internal hints for the interviewer prompt. Not shown as "personality". */
  style: string[];
  focus: string[];
  impressedBy: string[];
  /** Professional summary. */
  about: string;
  basedOn: string;
  voiceHint: "female" | "male";
  verifiedBy?: string;
  createdAt: string;
}

export interface Job {
  title: string;
  company: string;
  companySlug?: string;
  /** Matching role guide at the company, if there is one. */
  roleId?: string;
  location: string;
  level: Level;
  field: FieldId;
  /** The role's own field when a round runs on another model (e.g. a recruiter call on the behavioural one). */
  roleField?: FieldId;
  roundType: string;
  summary: string;
  requirements: string[];
  keyterms: string[];
}

export interface Competency {
  id: string;
  label: string;
  description: string;
  weight: number;
  mustCover: boolean;
}

export interface Stage {
  id: string;
  label: string;
  turns: number;
  goal: string;
}

export interface PlannedQuestion {
  stage: string;
  competency: string;
  text: string;
  sourceId: string;
}

export interface InterviewPlan {
  opening: string;
  stages: Stage[];
  competencies: Competency[];
  questions: PlannedQuestion[];
  cvHooks: string[];
  companyContext: string;
}

export interface Turn {
  id: string;
  speaker: "interviewer" | "candidate";
  text: string;
  at: string;
  stage: string;
  durationMs?: number;
  clientTurnId?: string;
  code?: string;
  competency?: string;
  /** Interviewer turns only: the candidate cut in, and `text` is only the part that was heard. */
  interrupted?: boolean;
  /**
   * Candidate turns: `text` with likely speech-recognition errors fixed ("PFL" → "EPFL"). Written once, when the
   * interview ends, for the grading and the feedback. The interviewer's questions were based on `text`.
   */
  corrected?: string;
  /** Assessment interviews: the item this turn belongs to. */
  item?: string;
  /**
   * Assessment interviews: where the turn stands on the follow-up ladder. Interviewer: 0 the question, 1 the open
   * follow-up, 2 the pointed hint. Candidate: the answer to that turn.
   */
  rung?: number;
  /** Assessment interviews: not an answer ("can you repeat that?") or the interviewer's reply to it. Off the ladder. */
  aside?: boolean;
  /** Assessment interviews: this follow-up was asked because the answer was only a few words ("tell me a bit more"). */
  thin?: boolean;
}

// ---------- The assessment: a first interview scored against criteria fixed before it starts ----------

/** Every slot an assessment has ever had: stored interviews keep theirs. */
export const ASSESS_SLOTS = ["story", "why_job", "why_company", "why_industry", "approach", "project", "tradeoff", "exercise", "behav_1", "behav_2", "behav_3"] as const;
export type AssessSlot = (typeof ASSESS_SLOTS)[number];
/**
 * The slots of an assessment planned today, in the order they are asked: three on motivation, four technical
 * (from a warm-up to the hardest), one behavioural. With the follow-ups (see FOLLOW_UPS in assess.ts) that is
 * about ten questions. Until 8 Dec 2026 there were ten items with up to two follow-ups each, which was too long.
 */
export const PLAN_SLOTS = ["story", "why_job", "why_company", "project", "approach", "tradeoff", "exercise", "behav_1"] as const satisfies readonly AssessSlot[];

export const JOB_FAMILIES = ["software", "business", "research", "sales", "operations"] as const;
export type JobFamily = (typeof JOB_FAMILIES)[number];

export const FORM_RULES = ["answers", "structure", "specific", "length", "linked", "consistent"] as const;
export type FormRule = (typeof FORM_RULES)[number];

/** Something a good answer must contain, written before the question is asked. */
export interface AssessElement {
  id: string;
  text: string;
  /** Assessments planned before 8 Dec 2026 only: the pointed question that named this element. */
  hint?: string;
}

export interface AssessItem {
  id: string;
  slot: AssessSlot;
  part: 1 | 2 | 3;
  kind: "question" | "exercise";
  label: string;
  question: string;
  elements: AssessElement[];
}

export interface AssessItemResult {
  itemId: string;
  /** rung: at which answer the element came (0 the first, 1 after the follow-up, 2 after the hint, -1 never). */
  elements: { id: string; rung: number; score: number; quote: string }[];
  /** A rule that does not apply to this item (the job link in the exercise) is left out. */
  form: Partial<Record<FormRule, { score: number; quote: string; why: string }>>;
  followUp: boolean;
  hint: boolean;
  /** How long the first answer lasted. */
  seconds: number | null;
  /** 0 to 3. */
  content: number;
  /** 0 to 3. */
  formAvg: number;
  /** 0 to 100. */
  score: number;
}

export type AssessLevel = "not_ready" | "getting_there" | "ready" | "strong";

export interface AssessResult {
  /** 0 to 100. */
  overall: number;
  level: AssessLevel;
  parts: { part: 1 | 2 | 3; score: number | null; summary: string }[];
  items: AssessItemResult[];
  /** Items the candidate answered, out of those planned. */
  answered: number;
  planned: number;
  followUps: number;
  hints: number;
  weakest: { rule: FormRule; avg: number; itemId: string; quote: string; why: string }[];
}

export interface AssessState {
  family: JobFamily;
  items: AssessItem[];
  /** The item being asked; items.length once the interview is over. */
  itemIndex: number;
  /** Follow-ups already asked on this item: 0 or 1 (2 in assessments from before 8 Dec 2026, which also gave a hint). */
  step: number;
  /** Times the candidate asked to repeat or for a moment on this item. */
  asides: number;
  /** What the live check found so far, per item. It only decides the follow-ups; the score is graded afterwards. */
  live: Record<string, string[]>;
  /** Where the ladder stood before the last answer was judged, so that answer can be taken up again if the candidate speaks on. */
  undo?: { turnId: string; itemIndex: number; step: number; asides: number; covered?: string[] };
  result?: AssessResult;
}

export interface Assessment {
  turnId: string;
  at: string;
  updates: { competency: string; level: number; quote: string; note: string }[];
  answerQuality: "thin" | "partial" | "solid" | "strong";
  nextMove: { type: "follow_up" | "new_question" | "advance_stage" | "wrap_up"; target: string; hint: string };
}

export type Coverage = Record<string, { level: number; quotes: string[] }>;

export interface Report {
  readiness: "building" | "nearly" | "ready";
  summary: string;
  strengths: string[];
  focusNext: string[];
  competencies: {
    id: string;
    label: string;
    level: number;
    evidence: { turnIndex: number; quote: string }[];
    wentWell: string;
    toImprove: string;
    strongerAnswer: string;
    drillQuestion: string;
  }[];
  questions: { turnIndex: number; question: string; takeaway: string }[];
  nextSteps: string[];
  delivery: {
    wordsPerMinute: number | null;
    fillersPerMinute: number | null;
    talkShare: number;
    averageAnswerWords: number;
  };
}

export type InterviewStatus = "planning" | "ready" | "live" | "grading" | "done";

export interface Interview {
  id: string;
  createdAt: string;
  jobAdText: string;
  job: Job;
  personaId: string;
  mode: Mode;
  medium: Medium;
  /** Timed interviews run on a fixed clock and can't be paused. */
  timed: boolean;
  /** As long as the real round (from the company guide or the field's usual process). */
  durationMin: number;
  deadlineAt?: string;
  difficulty: Difficulty;
  focus: string[];
  drillCompetency?: string;
  /** The round of the hiring process this interview simulates. */
  round?: InterviewRound;
  status: InterviewStatus;
  /** "assessment": the scored first interview (see AssessState). Absent: a practice interview. */
  kind?: "assessment";
  assess?: AssessState;
  plan?: InterviewPlan;
  planError?: string;
  turns: Turn[];
  assessments: Assessment[];
  coverage: Coverage;
  coachNote?: string;
  stageIndex: number;
  stageTurns: number;
  wrappedUp?: boolean;
  startedAt?: string;
  endedAt?: string;
  report?: Report;
  reportError?: string;
  /** The speech-recognition fixes made for the feedback (see corrections.ts). Empty once checked with none found. */
  corrections?: { turnId: string; from: string; to: string }[];
  models: { interviewer: string; grader: string; planner: string; coach: string };
  loopId?: string;
  roundIndex?: number;
  goalId?: string;
  rating?: number;
  followupRatings: Record<string, 1 | -1>;
  usage: { inputTokens: number; outputTokens: number; usd: number };
  creditUsed?: "trial" | "subscription" | "pack" | "free";
}

export interface Loop {
  id: string;
  createdAt: string;
  title: string;
  company: string;
  interviewIds: string[];
  committee?: {
    decision: "advance" | "borderline" | "not_yet";
    summary: string;
    reasons: string[];
    whatWouldChange: string[];
  };
}

export interface Experience {
  id: string;
  createdAt: string;
  company: string;
  role: string;
  roundType: string;
  month: string;
  interviewerRole: string;
  questions: string[];
  notes: string;
  difficulty: number;
  status: "published" | "in_review" | "rejected";
}

export interface LedgerEntry {
  at: string;
  delta: number;
  reason: string;
}

export interface QuestionItem {
  id: string;
  field: FieldId;
  competency: string;
  text: string;
  difficulty: "easy" | "medium" | "hard";
  source: string;
  askedOn?: string;
  company?: string;
  verified: boolean;
}

export interface DB {
  version: number;
  profile: Profile;
  interviews: Record<string, Interview>;
  personas: Record<string, Persona>;
  loops: Record<string, Loop>;
  goals: Record<string, Goal>;
  experiences: Experience[];
  ledger: LedgerEntry[];
}
