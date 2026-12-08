import { withUser } from "@/lib/accounts";
import { readDB, trialEndFrom, updateDB } from "@/lib/db";
import type { Profile } from "@/lib/types";

export const GET = withUser(async () => {
  return Response.json(readDB().profile);
});

const EDITABLE: (keyof Profile)[] = [
  "name", "fields", "level", "targetRoles", "companies", "language", "realInterviewDate", "improveOptIn", "onboarded", "cv",
];

export const PATCH = withUser(async (req: Request) => {
  const body = (await req.json()) as Partial<Profile>;
  const profile = updateDB((db) => {
    for (const k of EDITABLE) if (k in body) (db.profile as unknown as Record<string, unknown>)[k] = body[k];
    // The free week starts when the profile is created.
    if (db.profile.onboarded && !db.profile.trialEndsAt) db.profile.trialEndsAt = trialEndFrom();
    if (body.settings) db.profile.settings = { ...db.profile.settings, ...body.settings };
    if (body.home) {
      const h = body.home;
      db.profile.home = {
        ...db.profile.home,
        ...h,
        weeklyTarget: Math.max(1, Math.min(14, Math.round(h.weeklyTarget ?? db.profile.home.weeklyTarget))),
        cards: { ...db.profile.home.cards, ...h.cards },
      };
    }
    return db.profile;
  });
  return Response.json(profile);
});
