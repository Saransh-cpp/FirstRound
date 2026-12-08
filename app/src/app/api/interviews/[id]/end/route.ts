import { withUser } from "@/lib/accounts";
import { after } from "next/server";
import { updateInterview } from "@/lib/db";
import { finalizeReport } from "@/lib/interviews";
import { keepUser } from "@/lib/tenant";

export const maxDuration = 120;

export const POST = withUser(async (_req: Request, ctx: RouteContext<"/api/interviews/[id]/end">) => {
  const { id } = await ctx.params;
  try {
    const iv = updateInterview(id, (cur) => {
      if (cur.status === "live" || cur.status === "ready") {
        cur.status = "grading";
        cur.endedAt = new Date().toISOString();
      }
    });
    if (!iv.report && !iv.assess?.result) after(keepUser(() => finalizeReport(id)));
    return Response.json({ ok: true });
  } catch {
    return Response.json({ error: "Interview not found." }, { status: 404 });
  }
});
