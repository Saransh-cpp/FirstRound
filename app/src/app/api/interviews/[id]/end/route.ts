import { after } from "next/server";
import { updateInterview } from "@/lib/db";
import { finalizeReport } from "@/lib/interviews";

export const maxDuration = 120;

export async function POST(_req: Request, ctx: RouteContext<"/api/interviews/[id]/end">) {
  const { id } = await ctx.params;
  try {
    const iv = updateInterview(id, (cur) => {
      if (cur.status === "live" || cur.status === "ready") {
        cur.status = "grading";
        cur.endedAt = new Date().toISOString();
      }
    });
    if (!iv.report) after(() => finalizeReport(id));
    return Response.json({ ok: true });
  } catch {
    return Response.json({ error: "Interview not found." }, { status: 404 });
  }
}
