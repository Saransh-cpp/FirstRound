import { withUser } from "@/lib/accounts";
import { requireInterviewReady } from "@/lib/guard";
import { readDB, updateDB } from "@/lib/db";
import { entitlementFor } from "@/lib/entitlements";

/**
 * The candidate pressed Start in the room. This is the moment a credit is used,
 * and for timed interviews the moment the clock starts.
 */
export const POST = withUser(async (_req: Request, ctx: RouteContext<"/api/interviews/[id]/start">) => {
  const denied = requireInterviewReady();
  if (denied) return denied;
  const { id } = await ctx.params;
  const db = readDB();
  const iv = db.interviews[id];
  if (!iv) return Response.json({ error: "Interview not found." }, { status: 404 });
  if (iv.startedAt) return Response.json({ startedAt: iv.startedAt, deadlineAt: iv.deadlineAt ?? null });
  const ent = entitlementFor(db, iv);
  if (!ent) return Response.json({ error: "no_credits" }, { status: 402 });
  const now = new Date();
  const out = updateDB((d) => {
    const cur = d.interviews[id];
    cur.creditUsed = ent;
    if (ent === "pack") d.ledger.push({ at: now.toISOString(), delta: -1, reason: `Interview: ${cur.job.title}` });
    cur.status = "live";
    cur.startedAt = now.toISOString();
    if (cur.timed) cur.deadlineAt = new Date(now.getTime() + cur.durationMin * 60000).toISOString();
    return { startedAt: cur.startedAt, deadlineAt: cur.deadlineAt ?? null };
  });
  return Response.json(out);
});
