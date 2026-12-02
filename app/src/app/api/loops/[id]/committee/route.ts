import { committeeDebrief } from "@/lib/ai";
import { readDB, updateDB } from "@/lib/db";

export const maxDuration = 120;

export async function POST(_req: Request, ctx: RouteContext<"/api/loops/[id]/committee">) {
  const { id } = await ctx.params;
  const db = readDB();
  const loop = db.loops[id];
  if (!loop) return Response.json({ error: "Loop not found." }, { status: 404 });
  const rounds = loop.interviewIds.map((x) => db.interviews[x]).filter((r) => r?.report);
  if (!rounds.length) return Response.json({ error: "Finish at least one round first." }, { status: 409 });
  const committee = await committeeDebrief(rounds);
  updateDB((d) => {
    d.loops[id].committee = committee;
  });
  return Response.json({ committee });
}
