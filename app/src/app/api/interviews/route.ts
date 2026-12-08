import { withUser } from "@/lib/accounts";
import { requireInterviewReady } from "@/lib/guard";
import { createInterview, type CreateParams } from "@/lib/interviews";
import { readDB } from "@/lib/db";
import { interviewersFor, isSimulated, pickInterviewer, processFor, roundField, roundRef } from "@/lib/companies";
import type { InterviewRound } from "@/lib/types";

export const POST = withUser(async (req: Request) => {
  const denied = requireInterviewReady();
  if (denied) return denied;
  const body = (await req.json()) as Partial<CreateParams> & { fromId?: string; roundId?: string; firstRound?: boolean; assessment?: boolean };
  const db = readDB();

  // Only the assessment is open (user's decision, 8 Dec 2026). Practice interviews and the short practice rounds
  // below belong to the training plan, which is not open yet: their code stays, but nothing can start them.
  if (!body.firstRound) return Response.json({ error: "Only the assessment is open for now." }, { status: 403 });

  // Short drill based on an earlier interview.
  if (body.fromId && body.drillCompetency) {
    const src = db.interviews[body.fromId];
    if (!src) return Response.json({ error: "Interview not found." }, { status: 404 });
    const iv = createInterview({
      jobAdText: src.jobAdText,
      job: src.job,
      personaId: src.personaId,
      mode: "coach",
      medium: "voice",
      difficulty: src.difficulty,
      focus: [body.drillCompetency],
      drillCompetency: body.drillCompetency,
      goalId: src.goalId,
    });
    return Response.json({ id: iv.id });
  }

  // The standard interview: the first live round of the process, with the interviewer who usually runs it.
  // Every one of these is graded on the same first-round areas, so they can be compared.
  if (body.firstRound) {
    if (!body.job) return Response.json({ error: "Missing job." }, { status: 400 });
    const rounds = processFor(body.job).rounds;
    const raw = rounds.find((r) => isSimulated(r) && r.type === "screen");
    const round: InterviewRound = (raw && roundRef(rounds, raw.id)) || {
      id: "first",
      label: "First-round interview",
      type: "screen",
      detail: "A first conversation about you, your background and why you want this role.",
      number: 1,
      total: 1,
    };
    const personas = interviewersFor(Object.values(db.personas), body.job.companySlug);
    const personaId = pickInterviewer(raw ?? { id: round.id, label: round.label, type: "screen", detail: round.detail }, personas, "behavioural");
    if (!db.personas[personaId]) return Response.json({ error: "No interviewer is available." }, { status: 500 });
    const iv = createInterview({
      assessment: true,
      jobAdText: body.jobAdText ?? "",
      job: { ...body.job, field: "behavioural", roleField: body.job.field, roundType: round.label },
      round,
      personaId,
      mode: "exam",
      medium: "voice",
      difficulty: "realistic",
      focus: [],
      timed: false,
    });
    return Response.json({ id: iv.id });
  }

  if (!body.job || !body.personaId) return Response.json({ error: "Missing job or interviewer." }, { status: 400 });
  if (!db.personas[body.personaId]) return Response.json({ error: "Unknown interviewer." }, { status: 400 });

  // The round of the hiring process to simulate. Online assessments are listed but never simulated.
  let job = body.job;
  let round: CreateParams["round"];
  if (body.roundId) {
    const rounds = processFor(job).rounds;
    const raw = rounds.find((r) => r.id === body.roundId);
    if (!raw) return Response.json({ error: "Unknown round." }, { status: 400 });
    if (!isSimulated(raw)) return Response.json({ error: "Online assessments aren't part of Firstround. Pick an interview round." }, { status: 400 });
    round = roundRef(rounds, raw.id);
    job = { ...job, field: roundField(raw, job.field), roleField: job.field, roundType: raw.label };
  }

  const iv = createInterview({
    jobAdText: body.jobAdText ?? "",
    job,
    round,
    personaId: body.personaId,
    mode: body.mode ?? "exam",
    medium: body.medium ?? "voice",
    difficulty: body.difficulty ?? "realistic",
    focus: body.focus ?? [],
    timed: !!body.timed,
    goalId: body.goalId && db.goals[body.goalId] ? body.goalId : undefined,
  });
  return Response.json({ id: iv.id });
});
