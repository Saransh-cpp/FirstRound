import { withUser } from "@/lib/accounts";
import { googleVoiceOn, GoogleVoiceError, recognize } from "@/lib/google-voice";

export const maxDuration = 60;

// One request holds at most about a minute of speech (Google's limit for a direct request).
const MAX_BYTES = 6_000_000;

/**
 * A stretch of the candidate's answer as text. Body: raw 16-bit mono samples; ?rate=16000&lang=en-US.
 * With &times=1 the answer also says when the last word ends (`end`, seconds from the start of the audio).
 * The audio is passed on to Google and not kept.
 */
export const POST = withUser(async (req: Request) => {
  if (!googleVoiceOn()) return Response.json({ error: "Transcription is not set up." }, { status: 404 });
  const url = new URL(req.url);
  const rate = Math.round(Number(url.searchParams.get("rate")));
  const lang = url.searchParams.get("lang") ?? "";
  if (!(rate >= 8000 && rate <= 48000)) return Response.json({ error: "Unknown sample rate." }, { status: 400 });
  const pcm = Buffer.from(await req.arrayBuffer());
  if (!pcm.length) return Response.json({ text: "" });
  if (pcm.length > MAX_BYTES) return Response.json({ error: "Too much audio in one request." }, { status: 413 });
  try {
    return Response.json(await recognize(pcm, rate, /^[a-z]{2,3}-[A-Z]{2}$/.test(lang) ? lang : "en-US", url.searchParams.get("times") === "1"));
  } catch (err) {
    const e = err instanceof GoogleVoiceError ? err : new GoogleVoiceError(500, "The transcription failed.");
    console.error("google voice (transcribe):", e.status, e.message);
    return Response.json({ error: e.message }, { status: e.status === 400 ? 502 : e.status });
  }
});
