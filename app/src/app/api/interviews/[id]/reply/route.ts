import { after } from "next/server";
import { replyStream } from "@/lib/brain";
import { getInterview } from "@/lib/db";

export const maxDuration = 60;

/**
 * One interview turn. Used by the browser voice engine and by the LiveKit
 * agent (llm_node). Body: { text, clientTurnId?, durationMs?, code?, heard? }.
 * `heard`: the candidate interrupted, and this is the part of the last reply they actually heard.
 * Empty text returns the opening line. Responds with streamed plain text.
 */
export async function POST(req: Request, ctx: RouteContext<"/api/interviews/[id]/reply">) {
  const { id } = await ctx.params;
  const secret = process.env.FR_AGENT_SECRET;
  const fromAgent = req.headers.get("x-fr-agent") === "1";
  if (fromAgent && secret && req.headers.get("x-fr-agent-secret") !== secret) {
    return new Response("Unauthorized", { status: 401 });
  }
  const iv = getInterview(id);
  if (!iv?.plan) return new Response("Interview not ready", { status: 409 });
  const body = (await req.json()) as { text?: string; clientTurnId?: string; durationMs?: number; code?: string; timeUp?: boolean; heard?: string };
  // The LiveKit agent forwards a time-up signal as a sentinel text message.
  if (body.text?.trim() === "__time_up__") {
    body.text = "";
    body.timeUp = true;
  }

  try {
    const { stream, grading } = await replyStream(id, {
      text: body.text ?? "",
      clientTurnId: body.clientTurnId,
      durationMs: body.durationMs,
      code: body.code,
      timeUp: body.timeUp,
      heard: typeof body.heard === "string" ? body.heard.slice(0, 4000) : undefined,
    });
    if (grading) after(() => grading);
    const encoder = new TextEncoder();
    const readable = new ReadableStream({
      async pull(controller) {
        try {
          const { value, done } = await stream.next();
          if (done) controller.close();
          else controller.enqueue(encoder.encode(value));
        } catch (err) {
          console.error("reply stream failed", err);
          controller.enqueue(encoder.encode(" Sorry, I lost my train of thought. Could you say that again?"));
          controller.close();
        }
      },
    });
    return new Response(readable, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
  } catch (err) {
    console.error(err);
    return new Response("Sorry, something went wrong on our side. Could you repeat that?", { status: 200 });
  }
}
