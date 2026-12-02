import { requireInterviewReady } from "@/lib/guard";
import { readDB, newId, updateDB } from "@/lib/db";
import { createInterview } from "@/lib/interviews";
import { canUseLoops } from "@/lib/entitlements";
import type { Job, Length, Mode } from "@/lib/types";

/** A full loop: three rounds with different interviewers, then a committee debrief. */
export async function POST(req: Request) {
  const denied = requireInterviewReady();
  if (denied) return denied;
  const db = readDB();
  if (!canUseLoops(db)) return Response.json({ error: "Full loops are part of Pro." }, { status: 402 });
  const b = (await req.json()) as { job: Job; jobAdText: string; mode: Mode; length: Length };
  const personas = Object.values(db.personas);
  const atCompany = personas.filter((p) => p.companySlug && p.companySlug === b.job.companySlug);
  const pick = (kinds: string[]) => atCompany.find((p) => kinds.includes(p.kind)) ?? personas.find((p) => kinds.includes(p.kind))!;
  const rounds = [
    { label: "Screening", personaId: pick(["general"]).id, field: "behavioural" as const, length: "short" as Length },
    { label: "Technical", personaId: pick(["role_based", "senior"]).id, field: b.job.field, length: b.length },
    { label: "Hiring manager", personaId: pick(["verified", "general"]).id, field: "behavioural" as const, length: "short" as Length },
  ];
  const loopId = newId("loop");
  const ids = rounds.map((r, i) =>
    createInterview({
      jobAdText: b.jobAdText,
      job: { ...b.job, field: r.field, roundType: r.label },
      personaId: r.personaId,
      mode: b.mode,
      medium: "voice",
      length: r.length,
      difficulty: "realistic",
      focus: [],
      loopId,
      roundIndex: i,
    }).id,
  );
  updateDB((d) => {
    d.loops[loopId] = { id: loopId, createdAt: new Date().toISOString(), title: b.job.title, company: b.job.company, interviewIds: ids };
  });
  return Response.json({ id: loopId });
}
