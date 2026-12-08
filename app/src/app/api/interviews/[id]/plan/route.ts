import { withUser } from "@/lib/accounts";
import { ensurePlan } from "@/lib/interviews";

export const maxDuration = 120;

export const POST = withUser(async (_req: Request, ctx: RouteContext<"/api/interviews/[id]/plan">) => {
  const { id } = await ctx.params;
  try {
    const iv = await ensurePlan(id);
    return Response.json({ status: iv.status, error: iv.planError ?? null });
  } catch {
    return Response.json({ error: "Interview not found." }, { status: 404 });
  }
});
