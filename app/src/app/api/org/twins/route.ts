import { newId, updateDB } from "@/lib/db";
import type { FieldId, Persona } from "@/lib/types";
import { COMPANIES } from "@/lib/seed";

export async function POST(req: Request) {
  const b = (await req.json()) as {
    name: string; role: string; team: string; companySlug: string; field: FieldId;
    style: string; focus: string; impressedBy: string; about: string; voiceHint: "female" | "male";
    consentName: boolean; consentVoice: boolean;
  };
  if (!b.consentName) return Response.json({ error: "Consent is required to publish a verified twin." }, { status: 400 });
  const company = COMPANIES.find((c) => c.slug === b.companySlug);
  const split = (s: string) => s.split(",").map((x) => x.trim()).filter(Boolean).slice(0, 4);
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
