import { headers } from "next/headers";
import { createGuest, sessionUid, startSession } from "@/lib/accounts";

// A generous limit per address, so a script can't fill the disk with guests. A campus shares few addresses.
const PER_HOUR = 60;
const made = new Map<string, number[]>();

/** Start without an account: called by the Start page just before a visitor's first interview. */
export async function POST() {
  if (await sessionUid()) return Response.json({ ok: true });
  const h = await headers();
  const from = h.get("fly-client-ip") || h.get("x-forwarded-for")?.split(",")[0].trim() || "local";
  const recent = (made.get(from) ?? []).filter((t) => t > Date.now() - 3_600_000);
  if (recent.length >= PER_HOUR) return Response.json({ error: "Too many new visitors from this network right now. Try again later, or create an account." }, { status: 429 });
  made.set(from, [...recent, Date.now()]);
  await startSession(createGuest().id);
  return Response.json({ ok: true });
}
