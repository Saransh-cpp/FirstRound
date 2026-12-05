import { getInterview, newId, readDB, updateDB, updateInterview } from "./db";
import { generatePlan, writeReport, committeeDebrief } from "./ai";
import { modelsForField } from "./models";
import { DEFAULT_ROUND_MINUTES } from "./companies";
import type { Difficulty, Interview, InterviewRound, Job, Medium, Mode } from "./types";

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
    // Practice is as long as the real round. Drills are short exercises, not rounds.
    durationMin: p.drillCompetency ? 5 : (p.round?.minutes ?? DEFAULT_ROUND_MINUTES),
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
  const iv = getInterview(id);
  if (!iv || iv.report) return;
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
    hasReport: !!iv.report,
    reportError: iv.reportError,
  };
}
