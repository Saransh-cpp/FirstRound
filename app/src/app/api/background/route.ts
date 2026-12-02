import { parseCv } from "@/lib/ai";
import { isOffline } from "@/lib/claude";
import { updateDB } from "@/lib/db";
import type { Background, ParsedCV } from "@/lib/types";

export const maxDuration = 60;

function merge(a: ParsedCV | undefined, b: ParsedCV): ParsedCV {
  if (!a) return b;
  const uniq = <T,>(xs: T[], key: (x: T) => string) => {
    const seen = new Set<string>();
    return xs.filter((x) => {
      const k = key(x).toLowerCase().trim();
      if (!k || seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  };
  return {
    name: a.name || b.name,
    headline: a.headline || b.headline,
    level: a.level,
    education: uniq([...a.education, ...b.education], (x) => x),
    skills: uniq([...a.skills, ...b.skills], (x) => x).slice(0, 30),
    projects: uniq([...a.projects, ...b.projects], (x) => x.name),
    experience: uniq([...a.experience, ...b.experience], (x) => `${x.role}|${x.org}`),
  };
}

/**
 * Professional background: a LinkedIn PDF ("More → Save to PDF"), pasted
 * profile text, or a short written summary. Merged into the profile.
 */
export async function POST(req: Request) {
  const form = await req.formData();
  const source = (String(form.get("source") ?? "summary") as Background["source"]) || "summary";
  const text = String(form.get("text") ?? "").trim();
  const file = form.get("file");
  let pdfBase64: string | undefined;
  if (file && typeof file !== "string" && file.size > 0) {
    if (file.type !== "application/pdf") return Response.json({ error: "Please upload the PDF from LinkedIn." }, { status: 400 });
    pdfBase64 = Buffer.from(await file.arrayBuffer()).toString("base64");
  }
  if (!text && !pdfBase64) return Response.json({ error: "Add your LinkedIn PDF, paste your profile, or write a short summary." }, { status: 400 });
  if (source === "summary" && text.split(/\s+/).length < 15) {
    return Response.json({ error: "Write a few sentences: what you study, what you've worked on, and what you're looking for." }, { status: 400 });
  }
  try {
    const canParse = !(isOffline() && pdfBase64 && !text);
    const parsed = canParse ? await parseCv({ text, pdfBase64 }) : null;
    const profile = updateDB((db) => {
      if (parsed) db.profile.cv = merge(db.profile.cv, parsed);
      db.profile.background = {
        source,
        summary: source === "summary" ? text.slice(0, 1500) : parsed?.headline || "LinkedIn profile added",
        addedAt: new Date().toISOString(),
      };
      return db.profile;
    });
    return Response.json({ profile });
  } catch (err) {
    console.error(err);
    return Response.json({ error: "We couldn't read that. You can paste the text or write a short summary instead." }, { status: 500 });
  }
}
