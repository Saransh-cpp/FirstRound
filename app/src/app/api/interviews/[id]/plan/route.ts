import { ensurePlan } from "@/lib/interviews";

export const maxDuration = 120;

export async function POST(_req: Request, ctx: RouteContext<"/api/interviews/[id]/plan">) {
  const { id } = await ctx.params;
  try {
    const iv = await ensurePlan(id);
    return Response.json({ status: iv.status, error: iv.planError ?? null });
  } catch {
    return Response.json({ error: "Interview not found." }, { status: 404 });
  }
}
