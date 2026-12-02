import { requireInterviewReady } from "@/lib/guard";
import { createInterview, type CreateParams } from "@/lib/interviews";
import { readDB } from "@/lib/db";

export async function POST(req: Request) {
  const denied = requireInterviewReady();
  if (denied) return denied;
  const body = (await req.json()) as Partial<CreateParams> & { fromId?: string };
  const db = readDB();

  // Short drill based on an earlier interview.
  if (body.fromId && body.drillCompetency) {
    const src = db.interviews[body.fromId];
    if (!src) return Response.json({ error: "Interview not found." }, { status: 404 });
    const iv = createInterview({
      jobAdText: src.jobAdText,
      job: src.job,
      personaId: src.personaId,
      mode: "coach",
      medium: src.medium,
      length: "short",
      difficulty: src.difficulty,
      focus: [body.drillCompetency],
      drillCompetency: body.drillCompetency,
      goalId: src.goalId,
    });
    return Response.json({ id: iv.id });
  }

  if (!body.job || !body.personaId) return Response.json({ error: "Missing job or interviewer." }, { status: 400 });
  if (!db.personas[body.personaId]) return Response.json({ error: "Unknown interviewer." }, { status: 400 });
  const iv = createInterview({
    jobAdText: body.jobAdText ?? "",
    job: body.job,
    personaId: body.personaId,
    mode: body.mode ?? "exam",
    medium: body.medium ?? "voice",
    length: body.length ?? "standard",
    difficulty: body.difficulty ?? "realistic",
    focus: body.focus ?? [],
    timed: !!body.timed,
    goalId: body.goalId && db.goals[body.goalId] ? body.goalId : undefined,
  });
  return Response.json({ id: iv.id });
}
