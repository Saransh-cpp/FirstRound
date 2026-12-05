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
