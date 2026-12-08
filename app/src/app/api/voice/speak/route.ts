import { withUser } from "@/lib/accounts";
import { googleVoiceOn, GoogleVoiceError, speak } from "@/lib/google-voice";

export const maxDuration = 30;

/**
 * One sentence in the interviewer's Google voice. Body: { text, voiceKey, gender, language, rate }.
 * Responds with raw 16-bit mono samples; the sample rate is in the x-sample-rate header.
 */
export const POST = withUser(async (req: Request) => {
  if (!googleVoiceOn()) return Response.json({ error: "Google voice is not set up." }, { status: 404 });
  const b = (await req.json().catch(() => ({}))) as { text?: string; voiceKey?: string; gender?: string; language?: string; rate?: number };
  const text = (b.text ?? "").trim().slice(0, 1500);
  if (!text) return Response.json({ error: "Nothing to say." }, { status: 400 });
  try {
    const { pcm, rate } = await speak({
      text,
      voiceKey: String(b.voiceKey ?? "").slice(0, 80),
      gender: b.gender === "male" ? "male" : "female",
      language: /^[a-z]{2,3}-[A-Z]{2}$/.test(b.language ?? "") ? b.language! : "en-US",
      rate: Number(b.rate) || 1,
    });
    return new Response(new Uint8Array(pcm), { headers: { "content-type": "application/octet-stream", "x-sample-rate": String(rate), "cache-control": "no-store" } });
  } catch (err) {
    const e = err instanceof GoogleVoiceError ? err : new GoogleVoiceError(500, "The voice failed.");
    console.error("google voice (speak):", e.status, e.message);
    return Response.json({ error: e.message }, { status: e.status === 400 ? 502 : e.status });
  }
});
