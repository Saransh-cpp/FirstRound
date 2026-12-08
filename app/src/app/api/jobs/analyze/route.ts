import { withUser } from "@/lib/accounts";
import { analyzeJob } from "@/lib/ai";
import { readDB } from "@/lib/db";
import { createPersona } from "@/lib/personas";
import { findCompany, guideFor, interviewersFor, jobFromGuide, matchRole } from "@/lib/companies";
import type { Job, Persona } from "@/lib/types";

export const maxDuration = 60;

interface Body {
  text?: string;
  /** "company/role" when the job comes from a company guide. */
  guide?: string;
  company?: string;
  role?: string;
  /** What the candidate knows about their interviewer: a title, a few lines, or their public profile text. */
  interviewer?: string;
}

/** Reads a job (an ad, a company and role, or a known guide) and returns it with suitable interviewers. */
export const POST = withUser(async (req: Request) => {
  const b = (await req.json()) as Body;
  const text = b.text?.trim() ?? "";
  const companyName = b.company?.trim().slice(0, 80) ?? "";
  const title = b.role?.trim().slice(0, 120) ?? "";

  const [slug, roleId] = (b.guide ?? "").split("/");
  let known = guideFor(slug, roleId);
  // A company and role we have a guide for, typed without an ad.
  if (!known && !text && companyName && title) {
    const company = findCompany(companyName);
    const role = company && matchRole(company, title);
    if (company && role) known = { company, role };
  }
  if (!known && !text && !title) {
    return Response.json({ error: "Paste the job description, or add the role you're applying for." }, { status: 400 });
  }

  let job: Job;
  try {
    job = known ? jobFromGuide(known.company, known.role) : await analyzeJob(text, { company: companyName, title });
  } catch (err) {
    console.error(err);
    return Response.json({ error: "We couldn't read that job description." }, { status: 500 });
  }
  if (!known) {
    const company = findCompany(job.company);
    const role = company ? matchRole(company, job.title, job.field) : undefined;
    job = { ...job, roleId: role?.id };
  }

  let interviewer: Persona | undefined;
  let note: string | undefined;
  if (b.interviewer?.trim()) {
    try {
      interviewer = await createPersona(b.interviewer, job);
    } catch (err) {
      console.error(err);
      note = "We couldn't model your interviewer from that text, so you can choose one in the next steps.";
    }
  }

  const personas = interviewersFor(Object.values(readDB().personas), job.companySlug).filter((p) => p.id !== interviewer?.id);
  return Response.json({ job, personas: interviewer ? [interviewer, ...personas] : personas, interviewer, note });
});
