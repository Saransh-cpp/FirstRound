import { updateDB } from "@/lib/db";
import { requireProfile } from "@/lib/guard";

/** Count existing interviews towards a goal. */
export async function POST(req: Request, ctx: RouteContext<"/api/goals/[id]/link">) {
  const denied = requireProfile();
  if (denied) return denied;
  const { id } = await ctx.params;
  const { interviewIds } = (await req.json()) as { interviewIds: string[] };
  const ok = updateDB((db) => {
    if (!db.goals[id]) return false;
    for (const x of interviewIds ?? []) if (db.interviews[x]) db.interviews[x].goalId = id;
    return true;
  });
  return ok ? Response.json({ ok: true }) : Response.json({ error: "Goal not found." }, { status: 404 });
}
