import { profileReady, readDB } from "./db";

/** Returns a 401 response for visitors without a profile, or null when allowed. */
export function requireProfile(): Response | null {
  if (readDB().profile.onboarded) return null;
  return Response.json({ error: "Create a profile first." }, { status: 401 });
}

/** Interviews need a profile with a CV and background. */
export function requireInterviewReady(): Response | null {
  const db = readDB();
  if (!db.profile.onboarded) return Response.json({ error: "Create a profile first." }, { status: 401 });
  if (!profileReady(db)) {
    return Response.json({ error: "Add your CV and background before starting an interview.", code: "profile_incomplete" }, { status: 409 });
  }
  return null;
}
