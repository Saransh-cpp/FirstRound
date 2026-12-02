import { buildPersona } from "@/lib/ai";
import { newId, updateDB } from "@/lib/db";
import type { Job, Persona } from "@/lib/types";

export const maxDuration = 60;

export async function POST(req: Request) {
  const { text, job } = (await req.json()) as { text: string; job: Job };
  if (!text?.trim()) return Response.json({ error: "Paste the interviewer's public profile text." }, { status: 400 });
  try {
    const base = await buildPersona(text, job);
    const persona: Persona = { ...base, id: newId("p"), createdAt: new Date().toISOString() };
    updateDB((db) => {
      db.personas[persona.id] = persona;
    });
    // The pasted text is not stored anywhere.
    return Response.json({ persona });
  } catch (err) {
    console.error(err);
    return Response.json({ error: "We couldn't build that interviewer. Try a general interviewer instead." }, { status: 500 });
  }
}
