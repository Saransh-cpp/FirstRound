import { withUser } from "@/lib/accounts";
import { getInterview } from "@/lib/db";
import { roomState } from "@/lib/interviews";

export const GET = withUser(async (_req: Request, ctx: RouteContext<"/api/interviews/[id]/state">) => {
  const { id } = await ctx.params;
  const iv = getInterview(id);
  if (!iv) return Response.json({ error: "Interview not found." }, { status: 404 });
  return Response.json(roomState(iv), { headers: { "cache-control": "no-store" } });
});
