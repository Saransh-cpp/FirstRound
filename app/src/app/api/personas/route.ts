import { createPersona } from "@/lib/personas";
import type { Job } from "@/lib/types";

export const maxDuration = 60;

export async function POST(req: Request) {
  const { text, job } = (await req.json()) as { text: string; job: Job };
  if (!text?.trim()) return Response.json({ error: "Paste the interviewer's public profile text." }, { status: 400 });
  try {
    return Response.json({ persona: await createPersona(text, job) });
  } catch (err) {
    console.error(err);
    return Response.json({ error: "We couldn't build that interviewer. Try a general interviewer instead." }, { status: 500 });
  }
}
