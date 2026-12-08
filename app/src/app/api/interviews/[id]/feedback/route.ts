import { withUser } from "@/lib/accounts";
import { updateInterview } from "@/lib/db";

export const POST = withUser(async (req: Request, ctx: RouteContext<"/api/interviews/[id]/feedback">) => {
  const { id } = await ctx.params;
  const body = (await req.json()) as { rating?: number; turnId?: string; value?: 1 | -1 };
  updateInterview(id, (iv) => {
    if (typeof body.rating === "number") iv.rating = Math.max(1, Math.min(5, Math.round(body.rating)));
    if (body.turnId && (body.value === 1 || body.value === -1)) iv.followupRatings[body.turnId] = body.value;
  });
  return Response.json({ ok: true });
});
