import { analyzeJob } from "@/lib/ai";
import { readDB } from "@/lib/db";

export const maxDuration = 60;

export async function POST(req: Request) {
  const { text } = (await req.json()) as { text: string };
  if (!text?.trim()) return Response.json({ error: "Paste a job description first." }, { status: 400 });
  try {
    const job = await analyzeJob(text);
    const db = readDB();
    const all = Object.values(db.personas);
    const atCompany = all.filter((p) => job.companySlug && p.companySlug === job.companySlug);
    const generic = all.filter((p) => p.kind === "general" || p.kind === "senior");
    return Response.json({ job, personas: [...atCompany, ...generic] });
  } catch (err) {
    console.error(err);
    return Response.json({ error: "We couldn't read that job description." }, { status: 500 });
  }
}
