import { requireInterviewReady } from "@/lib/guard";
import { readDB, newId, updateDB } from "@/lib/db";
import { createInterview } from "@/lib/interviews";
import { canUseLoops } from "@/lib/entitlements";
import { interviewersFor, isSimulated, pickInterviewer, processFor, roundField, roundRef } from "@/lib/companies";
import type { Difficulty, Job, Length, Medium, Mode } from "@/lib/types";

/** The full process: every interview round of the role (assessments skipped), then a committee debrief. */
export async function POST(req: Request) {
  const denied = requireInterviewReady();
  if (denied) return denied;
  const db = readDB();
  if (!canUseLoops(db)) return Response.json({ error: "The full process is part of Pro." }, { status: 402 });
  const b = (await req.json()) as {
    job: Job;
    jobAdText: string;
    mode: Mode;
    length: Length;
    medium?: Medium;
    difficulty?: Difficulty;
    timed?: boolean;
    goalId?: string;
  };
  const all = processFor(b.job).rounds;
  const personas = interviewersFor(Object.values(db.personas), b.job.companySlug);
  const loopId = newId("loop");
  const ids = all.filter(isSimulated).map((round, i) => {
    const field = roundField(round, b.job.field);
    return createInterview({
      jobAdText: b.jobAdText,
      job: { ...b.job, field, roleField: b.job.field, roundType: round.label },
      round: roundRef(all, round.id),
      personaId: pickInterviewer(round, personas, field),
      mode: b.mode,
      medium: b.medium ?? "voice",
      length: round.type === "screen" ? "short" : b.length,
      difficulty: b.difficulty ?? "realistic",
      timed: !!b.timed,
      focus: round.focus ?? [],
      loopId,
      roundIndex: i,
      goalId: b.goalId && db.goals[b.goalId] ? b.goalId : undefined,
    }).id;
  });
  updateDB((d) => {
    d.loops[loopId] = { id: loopId, createdAt: new Date().toISOString(), title: b.job.title, company: b.job.company, interviewIds: ids };
  });
  return Response.json({ id: loopId });
}
