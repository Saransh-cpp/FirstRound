import { updateDB } from "@/lib/db";
import { requireProfile } from "@/lib/guard";
import type { Goal } from "@/lib/types";

export async function PATCH(req: Request, ctx: RouteContext<"/api/goals/[id]">) {
  const denied = requireProfile();
  if (denied) return denied;
  const { id } = await ctx.params;
  const b = (await req.json()) as Partial<Goal>;
  const goal = updateDB((db) => {
    const g = db.goals[id];
    if (!g) return null;
    if (b.status) g.status = b.status;
    if (b.title !== undefined) g.title = b.title.trim() || g.title;
    if (b.targetInterviews !== undefined) g.targetInterviews = Math.max(1, Math.min(50, Math.round(Number(b.targetInterviews))));
    if (b.targetDate !== undefined) g.targetDate = b.targetDate || undefined;
    return g;
  });
  if (!goal) return Response.json({ error: "Goal not found." }, { status: 404 });
  return Response.json({ goal });
}
