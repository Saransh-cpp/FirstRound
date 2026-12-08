import { getInterview, newId, readDB, updateDB, updateInterview } from "./db";
import { correctTranscript, generatePlan, writeReport, committeeDebrief } from "./ai";
import { ASSESS_MINUTES, PARTS } from "./assess";
import { generateAssessPlan, gradeAssessment } from "./assess-ai";
import { correctTurns } from "./corrections";
import { modelsForField } from "./models";
import type { Difficulty, Interview, InterviewRound, Job, Medium, Mode } from "./types";

/** Every interview is about this long; the plan sizes its stages from it. */
export const INTERVIEW_MINUTES = 15;
export const PRACTICE_MINUTES = 5;

export interface CreateParams {
  jobAdText: string;
  job: Job;
  personaId: string;
  mode: Mode;
  medium: Medium;
  difficulty: Difficulty;
  focus: string[];
  timed?: boolean;
  drillCompetency?: string;
  loopId?: string;
  roundIndex?: number;
  goalId?: string;
  round?: InterviewRound;
  /** The scored first interview: ten fixed items instead of a free conversation. */
  assessment?: boolean;
}

export function createInterview(p: CreateParams): Interview {
  const id = newId("iv");
  const iv: Interview = {
    id,
    createdAt: new Date().toISOString(),
    jobAdText: p.jobAdText,
    job: p.job,
    personaId: p.personaId,
    mode: p.mode,
    medium: p.medium,
    timed: !!p.timed && !p.drillCompetency,
    // One fixed, short length, so a first try is cheap. Practice rounds on one area are shorter still.
    durationMin: p.assessment ? ASSESS_MINUTES : p.drillCompetency ? PRACTICE_MINUTES : INTERVIEW_MINUTES,
    kind: p.assessment ? "assessment" : undefined,
    difficulty: p.difficulty,
    focus: p.focus,
    drillCompetency: p.drillCompetency,
    round: p.round,
    status: "planning",
    turns: [],
    assessments: [],
    coverage: {},
    stageIndex: 0,
    stageTurns: 0,
    models: modelsForField(p.job.field),
    loopId: p.loopId,
    roundIndex: p.roundIndex,
    goalId: p.goalId,
    followupRatings: {},
    usage: { inputTokens: 0, outputTokens: 0, usd: 0 },
  };
  updateDB((db) => {
    db.interviews[id] = iv;
  });
  return iv;
}

export async function ensurePlan(id: string) {
  const iv = getInterview(id);
  if (!iv) throw new Error("Interview not found");
  if (iv.plan) return iv;
  const db = readDB();
  const persona = db.personas[iv.personaId];
  try {
    if (iv.kind === "assessment") {
      const { opening, state, usage } = await generateAssessPlan(iv, persona, db.profile);
      return updateInterview(id, (cur) => {
        cur.assess = state;
        // The room shows the three parts as its stages. Nothing else of a practice plan applies.
        cur.plan = {
          opening,
          stages: PARTS.map((p) => ({ id: p.id, label: p.label, turns: state.items.filter((i) => i.part === p.part).length, goal: "" })),
          competencies: [],
          questions: [],
          cvHooks: [],
          companyContext: "",
        };
        cur.status = "ready";
        cur.planError = undefined;
        if (usage) {
          cur.usage.inputTokens += usage.inputTokens;
          cur.usage.outputTokens += usage.outputTokens;
          cur.usage.usd += usage.usd;
        }
      });
    }
    const plan = await generatePlan(iv, persona, db.profile);
    return updateInterview(id, (cur) => {
      cur.plan = plan;
      cur.status = "ready";
      cur.planError = undefined;
    });
  } catch (err) {
    console.error("plan failed", err);
    return updateInterview(id, (cur) => {
      cur.planError = "We couldn't prepare this interview. Please try again.";
    });
  }
}

export async function finalizeReport(id: string) {
  let iv = getInterview(id);
  if (!iv || iv.report || iv.assess?.result) return;
  // First fix what speech recognition misheard, so the feedback is about what was said. If that fails, the
  // feedback is written on the answers as heard.
  if (!iv.corrections) {
    try {
      const { proposed, usage } = await correctTranscript(iv, readDB().profile);
      iv = updateInterview(id, (cur) => {
        cur.corrections = correctTurns(cur, proposed);
        if (usage) {
          cur.usage.inputTokens += usage.inputTokens;
          cur.usage.outputTokens += usage.outputTokens;
          cur.usage.usd += usage.usd;
        }
      });
    } catch (err) {
      console.error("transcript correction failed", err);
    }
  }
  if (iv.assess) {
    try {
      const { result, usage } = await gradeAssessment(iv, readDB().profile);
      updateInterview(id, (cur) => {
        cur.assess!.result = result;
        cur.status = "done";
        cur.reportError = undefined;
        if (usage) {
          cur.usage.inputTokens += usage.inputTokens;
          cur.usage.outputTokens += usage.outputTokens;
          cur.usage.usd += usage.usd;
        }
      });
    } catch (err) {
      console.error("assessment grading failed", err);
      updateInterview(id, (cur) => {
        cur.reportError = "We couldn't score the assessment this time. Your transcript is saved.";
        cur.status = "done";
      });
    }
    return;
  }
  try {
    const { report, usage } = await writeReport(iv);
    updateInterview(id, (cur) => {
      cur.report = report;
      cur.status = "done";
      cur.reportError = undefined;
      if (usage) {
        cur.usage.inputTokens += usage.inputTokens;
        cur.usage.outputTokens += usage.outputTokens;
        cur.usage.usd += usage.usd;
      }
    });
    // If this was the last round of a loop, run the committee debrief.
    const after = getInterview(id)!;
    if (after.loopId) {
      const db = readDB();
      const loop = db.loops[after.loopId];
      const rounds = loop?.interviewIds.map((x) => db.interviews[x]).filter(Boolean) ?? [];
      if (loop && !loop.committee && rounds.every((r) => r.report)) {
        const committee = await committeeDebrief(rounds);
        updateDB((d) => {
          d.loops[loop.id].committee = committee;
        });
      }
    }
  } catch (err) {
    console.error("report failed", err);
    updateInterview(id, (cur) => {
      cur.reportError = "We couldn't write the feedback this time. Your transcript is saved.";
      cur.status = "done";
    });
  }
}

/** Public, trimmed view of an interview for the room. */
export function roomState(iv: Interview) {
  const stages = iv.plan?.stages ?? [];
  return {
    id: iv.id,
    status: iv.status,
    timed: iv.timed,
    startedAt: iv.startedAt ?? null,
    deadlineAt: iv.deadlineAt ?? null,
    stageIndex: Math.min(iv.stageIndex, stages.length),
    stages: stages.map((s) => ({ id: s.id, label: s.label })),
    wrappedUp: !!iv.wrappedUp,
    coverage: (iv.plan?.competencies ?? []).map((c) => ({
      id: c.id,
      label: c.label,
      mustCover: c.mustCover,
      level: iv.coverage[c.id]?.level ?? -1,
    })),
    coachNote: iv.coachNote ?? "",
    turns: iv.turns.map((t) => ({ id: t.id, speaker: t.speaker, text: t.text })),
    hasReport: !!iv.report || !!iv.assess?.result,
    reportError: iv.reportError,
  };
}
