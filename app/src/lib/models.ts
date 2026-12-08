import { FIELD_IDS, type FieldId } from "./types";
import { FIELDS } from "./fields";

/**
 * Firstround model registry.
 *
 * The product only refers to Firstround model names. Each name resolves to
 * what serves it today: Claude + a field pack + a retrieval namespace.
 * When fine-tuned adapters exist, only `serve` changes here.
 */
export type ClaudeModel = "claude-haiku-5-5" | "claude-sonnet-5-5" | "claude-opus-5-5";

export interface ServeConfig {
  provider: "anthropic";
  model: ClaudeModel;
  effort: "low" | "medium" | "high";
  /** Live turns run with thinking off to keep latency low (Haiku 5.5 allows this at effort <= high). */
  thinking: "disabled" | "adaptive";
  maxTokens: number;
}

export interface ModelEntry {
  name: string;
  display: string;
  role: "router" | "interviewer" | "grader" | "planner" | "coach" | "committee" | "persona" | "parser" | "judge" | "assessor";
  field?: FieldId;
  serve: ServeConfig;
  /** Values shown on the Model lab page. Demo values for the prototype. */
  lab: { version: string; status: "live" | "beta"; trainingData: string };
}

const live = (model: ClaudeModel, maxTokens = 300): ServeConfig => ({
  provider: "anthropic",
  model,
  effort: "low",
  thinking: "disabled",
  maxTokens,
});
const think = (model: ClaudeModel, effort: ServeConfig["effort"], maxTokens = 8000): ServeConfig => ({
  provider: "anthropic",
  model,
  effort,
  thinking: "adaptive",
  maxTokens,
});

const fieldVersions: Record<FieldId, { v: string; status: "live" | "beta"; data: string }> = {
  swe: { v: "3", status: "live", data: "Interview reports and practice sessions, 2025–2026" },
  data: { v: "2", status: "live", data: "Interview reports and practice sessions, 2025–2026" },
  consulting: { v: "2", status: "live", data: "Case transcripts and interview reports, 2026" },
  behavioural: { v: "3", status: "live", data: "Practice sessions across all fields, 2025–2026" },
  finance: { v: "1", status: "beta", data: "Interview reports, 2026" },
  product: { v: "1", status: "beta", data: "Interview reports, 2026" },
  hardware: { v: "1", status: "beta", data: "Interview reports, 2026" },
  research: { v: "1", status: "beta", data: "Interview reports, 2026" },
  quant: { v: "1", status: "beta", data: "Interview reports and practice sessions, 2026" },
};

function fieldEntries(): ModelEntry[] {
  return FIELD_IDS.flatMap((f) => {
    const meta = fieldVersions[f];
    return [
      {
        name: `fr-${f}-interviewer`,
        display: `${FIELDS[f].label} · Interviewer`,
        role: "interviewer" as const,
        field: f,
        serve: live("claude-haiku-5-5"),
        lab: { version: meta.v, status: meta.status, trainingData: meta.data },
      },
      {
        name: `fr-${f}-grader`,
        display: `${FIELDS[f].label} · Grader`,
        role: "grader" as const,
        field: f,
        serve: think("claude-sonnet-5-5", "low", 2000),
        lab: { version: meta.v, status: meta.status, trainingData: "Expert-scored answers per rubric" },
      },
    ];
  });
}

export const MODELS: ModelEntry[] = [
  {
    name: "fr-router",
    display: "Router",
    role: "router",
    serve: think("claude-haiku-5-5", "low", 2000),
    lab: { version: "2", status: "live", trainingData: "Labelled job ads" },
  },
  {
    name: "fr-planner",
    display: "Interview planner",
    role: "planner",
    serve: think("claude-sonnet-5-5", "medium", 6000),
    lab: { version: "2", status: "live", trainingData: "Interview plans written with recruiters" },
  },
  {
    name: "fr-coach",
    display: "Feedback coach",
    role: "coach",
    serve: think("claude-sonnet-5-5", "medium", 8000),
    lab: { version: "2", status: "live", trainingData: "Rated feedback reports" },
  },
  {
    name: "fr-committee",
    display: "Hiring committee",
    role: "committee",
    serve: think("claude-opus-5-5", "medium", 6000),
    lab: { version: "1", status: "beta", trainingData: "Loop debriefs" },
  },
  {
    name: "fr-persona",
    display: "Interviewer twin builder",
    role: "persona",
    serve: think("claude-sonnet-5-5", "low", 3000),
    lab: { version: "1", status: "live", trainingData: "Role descriptions and interview styles" },
  },
  {
    name: "fr-parser",
    display: "CV and report parser",
    role: "parser",
    serve: think("claude-sonnet-5-5", "low", 4000),
    lab: { version: "1", status: "live", trainingData: "Annotated CVs and interview reports" },
  },
  {
    // Checks each answer of an assessment against its expected elements, between the answer and the interviewer's next line.
    name: "fr-judge",
    display: "Assessment · Live check",
    role: "judge",
    serve: think("claude-haiku-5-5", "low", 1500),
    lab: { version: "1", status: "beta", trainingData: "Answers marked against expected elements" },
  },
  {
    name: "fr-assessor",
    display: "Assessment · Grader",
    role: "assessor",
    serve: think("claude-sonnet-5-5", "medium", 16000),
    lab: { version: "1", status: "beta", trainingData: "Answers marked against expected elements" },
  },
  ...fieldEntries(),
];

export function getModel(name: string): ModelEntry {
  const m = MODELS.find((x) => x.name === name);
  if (!m) throw new Error(`Unknown Firstround model: ${name}`);
  return m;
}

export function modelsForField(field: FieldId) {
  return {
    interviewer: `fr-${field}-interviewer`,
    grader: `fr-${field}-grader`,
    planner: "fr-planner",
    coach: "fr-coach",
  };
}
