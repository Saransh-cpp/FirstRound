import { requireProfile } from "@/lib/guard";
import { readDB, updateDB } from "@/lib/db";
import { entitlementFor } from "@/lib/entitlements";

/** Enter the interview room. Nothing is charged until the candidate presses Start. */
export async function POST(_req: Request, ctx: RouteContext<"/api/interviews/[id]/join">) {
  const denied = requireProfile();
  if (denied) return denied;
  const { id } = await ctx.params;
  const db = readDB();
  const iv = db.interviews[id];
  if (!iv) return Response.json({ error: "Interview not found." }, { status: 404 });
  if (!iv.plan) return Response.json({ error: "Still preparing." }, { status: 409 });
  if (!entitlementFor(db, iv)) return Response.json({ error: "no_credits" }, { status: 402 });
  updateDB((d) => {
    const cur = d.interviews[id];
    if (cur.status === "ready") cur.status = "live";
  });
  return Response.json({ ok: true, medium: iv.medium });
}
