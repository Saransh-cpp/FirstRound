import { newId, updateDB } from "@/lib/db";
import type { CareerEntry, EducationEntry, FieldId, Persona } from "@/lib/types";
import { COMPANIES } from "@/lib/seed";

export async function POST(req: Request) {
  const b = (await req.json()) as {
    name: string; role: string; team: string; companySlug: string; field: FieldId;
    style: string; focus: string; impressedBy: string; about: string; voiceHint: "female" | "male";
    experience: string; education: string; skills: string; languages: string;
    consentName: boolean; consentVoice: boolean;
  };
  if (!b.consentName) return Response.json({ error: "Consent is required to publish a verified twin." }, { status: 400 });
  const company = COMPANIES.find((c) => c.slug === b.companySlug);
  const split = (s: string) => (s ?? "").split(",").map((x) => x.trim()).filter(Boolean).slice(0, 8);
  // One entry per line: "Title, Organisation, Years"
  const rows = (s: string) => (s ?? "").split("\n").map((l) => l.split(",").map((x) => x.trim())).filter((r) => r[0]);
  const experience: CareerEntry[] = rows(b.experience).map(([title, org = "", period = ""]) => ({ title, org, period }));
  const education: EducationEntry[] = rows(b.education).map(([degree, school = "", period = ""]) => ({ degree, school, period }));
  const current = experience[0] ?? { title: b.role.trim(), org: company?.name ?? "", period: "" };
  const persona: Persona = {
    id: newId("p"),
    kind: "verified",
    displayName: b.name.trim(),
    role: b.role.trim(),
    team: b.team.trim(),
    seniority: "",
    location: company?.location ?? "",
    companySlug: b.companySlug,
    fields: [b.field],
    headline: `${b.role.trim()} at ${company?.name ?? current.org}`,
    experience: experience.length ? experience : [{ title: b.role.trim(), org: company?.name ?? "", period: "" }],
    education,
    skills: split(b.skills),
    languages: split(b.languages),
    style: split(b.style),
    focus: split(b.focus),
    impressedBy: split(b.impressedBy),
    about: b.about.trim(),
    basedOn: `Created and verified by the interviewer${b.consentVoice ? ", with a consented voice" : ""} (demo)`,
    voiceHint: b.voiceHint,
    verifiedBy: company?.name,
    createdAt: new Date().toISOString(),
  };
  updateDB((db) => {
    db.personas[persona.id] = persona;
  });
  return Response.json({ persona });
}
