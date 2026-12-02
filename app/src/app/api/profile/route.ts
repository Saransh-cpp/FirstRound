import { readDB, updateDB } from "@/lib/db";
import type { Profile } from "@/lib/types";

export async function GET() {
  return Response.json(readDB().profile);
}

const EDITABLE: (keyof Profile)[] = [
  "name", "fields", "level", "targetRoles", "companies", "language", "realInterviewDate", "improveOptIn", "onboarded", "cv",
];

export async function PATCH(req: Request) {
  const body = (await req.json()) as Partial<Profile>;
  const profile = updateDB((db) => {
    for (const k of EDITABLE) if (k in body) (db.profile as unknown as Record<string, unknown>)[k] = body[k];
    if (body.settings) db.profile.settings = { ...db.profile.settings, ...body.settings };
    return db.profile;
  });
  return Response.json(profile);
}
