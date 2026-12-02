import { requireProfile } from "@/lib/guard";
import { processExperience, scrubPII } from "@/lib/ai";
import { newId, updateDB } from "@/lib/db";
import type { Experience } from "@/lib/types";

export const maxDuration = 60;

export async function POST(req: Request) {
  const denied = requireProfile();
  if (denied) return denied;
  const b = (await req.json()) as {
    company: string; role: string; roundType: string; month: string; interviewerRole: string;
    questions: string; notes: string; difficulty: number; nda: boolean;
  };
  if (!b.nda) return Response.json({ error: "Please confirm you're not sharing anything under NDA." }, { status: 400 });
  if (!b.company?.trim() || !b.month) return Response.json({ error: "Company and month are required." }, { status: 400 });
  const raw = `Company: ${b.company}\nRole: ${b.role}\nRound: ${b.roundType}\nInterviewer role: ${b.interviewerRole}\nQuestions:\n${b.questions}\nNotes: ${b.notes}`;
  try {
    const processed = await processExperience(raw);
    const exp: Experience = {
      id: newId("ex"),
      createdAt: new Date().toISOString(),
      company: processed?.company ?? b.company,
      role: processed?.role ?? b.role,
      roundType: processed?.roundType ?? b.roundType,
      month: b.month,
      interviewerRole: processed?.interviewerRole ?? scrubPII(b.interviewerRole),
      questions: processed?.questions ?? scrubPII(b.questions).split("\n").map((s) => s.trim()).filter(Boolean),
      notes: processed?.notes ?? scrubPII(b.notes),
      difficulty: Math.max(1, Math.min(5, Number(b.difficulty) || 3)),
      status: processed && !processed.publishable ? "rejected" : "published",
    };
    updateDB((db) => {
      db.experiences.unshift(exp);
      if (exp.status === "published") db.ledger.push({ at: exp.createdAt, delta: 1, reason: `Shared an interview at ${exp.company}` });
    });
    return Response.json({ experience: exp });
  } catch (err) {
    console.error(err);
    return Response.json({ error: "We couldn't process that report. Please try again." }, { status: 500 });
  }
}
