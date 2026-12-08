import { withUser } from "@/lib/accounts";
import { after } from "next/server";
import { replyStream } from "@/lib/brain";
import { getInterview } from "@/lib/db";
import { keepUser } from "@/lib/tenant";

export const maxDuration = 60;

/**
 * One interview turn. Used by the browser voice engine and by the LiveKit
 * agent (llm_node). Body: { text, clientTurnId?, durationMs?, code?, heard?, continues? }.
 * `heard`: the candidate interrupted, and this is the part of the last reply they actually heard.
 * `continues`: the candidate went on speaking over the last reply, so this text continues their previous answer.
 * Empty text returns the opening line. Responds with streamed plain text.
 */
export const POST = withUser(async (req: Request, ctx: RouteContext<"/api/interviews/[id]/reply">) => {
  const { id } = await ctx.params;
  const secret = process.env.FR_AGENT_SECRET;
  const fromAgent = req.headers.get("x-fr-agent") === "1";
  if (fromAgent && secret && req.headers.get("x-fr-agent-secret") !== secret) {
    return new Response("Unauthorized", { status: 401 });
  }
  const iv = getInterview(id);
  if (!iv?.plan) return new Response("Interview not ready", { status: 409 });
  const body = (await req.json()) as { text?: string; clientTurnId?: string; durationMs?: number; code?: string; timeUp?: boolean; heard?: string; continues?: boolean; mic?: Record<string, number> };
  // Numbers about the microphone during this answer (loudness and how much of it counted as speech): no audio, no words.
  if (body.mic && typeof body.mic === "object") console.info("mic", id, JSON.stringify(body.mic).slice(0, 300), `words=${(body.text ?? "").split(/\s+/).filter(Boolean).length} ms=${body.durationMs ?? "-"}`);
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
      continues: body.continues === true,
    });
    if (grading) after(keepUser(() => grading));
    const encoder = new TextEncoder();
    let cancelled = false;
    // The reply is produced while it streams, after this handler has returned: keep it on this account's data.
    const readable = new ReadableStream({
      pull: keepUser(async (controller: ReadableStreamDefaultController<Uint8Array>) => {
        try {
          const { value, done } = await stream.next();
          if (cancelled) return;
          if (done) controller.close();
          else controller.enqueue(encoder.encode(value));
        } catch (err) {
          if (cancelled) return;
          console.error("reply stream failed", err);
          try {
            controller.enqueue(encoder.encode(" Sorry, I lost my train of thought. Could you say that again?"));
            controller.close();
          } catch {}
        }
      }),
      // The candidate left mid-reply (closed the tab, lost the connection): finish the reply anyway, so it is saved
      // and the transcript doesn't end on an unanswered answer. Rejoining then repeats it.
      cancel: keepUser(async () => {
        cancelled = true;
        try {
          while (!(await stream.next()).done) {}
        } catch (err) {
          console.error("finishing an abandoned reply failed", err);
        }
      }),
    });
    return new Response(readable, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
  } catch (err) {
    console.error(err);
    return new Response("Sorry, something went wrong on our side. Could you repeat that?", { status: 200 });
  }
});
