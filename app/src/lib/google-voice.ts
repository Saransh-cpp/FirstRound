/**
 * Google Cloud speech, used when GOOGLE_CLOUD_API_KEY is set (in app/.env.local):
 * - Text-to-Speech for the interviewer's voice,
 * - Speech-to-Text for what the candidate says: the room records the microphone and sends each stretch of speech
 *   here, so the browser's own speech recognition is not used at all.
 * The key stays on the server. Without it the app keeps the on-device voice and the browser's recognition.
 */

const key = () => process.env.GOOGLE_CLOUD_API_KEY || process.env.GOOGLE_API_KEY || "";

export const googleVoiceOn = () => !!key();

/** An error from Google, with its own explanation (e.g. "API has not been enabled"), safe to show while setting up. */
export class GoogleVoiceError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

// Worth a second try: a busy or briefly unavailable service, and 403, which Google also returns now and then
// for a few minutes after an API has been enabled for a key.
const RETRY = new Set([403, 429, 500, 502, 503]);

async function call<T>(url: string, body: unknown, ms: number, attempt = 1): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": key() },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(ms),
    });
  } catch {
    throw new GoogleVoiceError(504, "The voice service didn't answer in time.");
  }
  if (RETRY.has(res.status) && attempt < 3) {
    await new Promise((r) => setTimeout(r, 350 * attempt));
    return call<T>(url, body, ms, attempt + 1);
  }
  if (!res.ok) {
    const detail = await res
      .json()
      .then((d) => String(d?.error?.message ?? ""))
      .catch(() => "");
    throw new GoogleVoiceError(res.status, detail || `The voice service answered ${res.status}.`);
  }
  return (await res.json()) as T;
}

// ---------- The interviewer's voice ----------

// Chirp 3 HD voices, Google's most natural ones.
const FEMALE = ["Aoede", "Kore", "Leda", "Zephyr"];
const MALE = ["Charon", "Puck", "Fenrir", "Orus"];
const SPEECH_RATE = 24000;

function voiceName(voiceKey: string, gender: "female" | "male") {
  const list = gender === "female" ? FEMALE : MALE;
  let h = 0;
  for (const c of voiceKey) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return list[h % list.length];
}

/** The samples of a WAV file, without its header. */
function wavSamples(wav: Buffer) {
  const at = wav.indexOf("data", 12, "latin1");
  if (wav.toString("latin1", 0, 4) !== "RIFF" || at < 0) return { pcm: wav, rate: SPEECH_RATE };
  const pcm = wav.subarray(at + 8);
  return { pcm: pcm.subarray(0, pcm.length - (pcm.length % 2)), rate: wav.readUInt32LE(24) || SPEECH_RATE };
}

// Which request shape this key and language accept, found once: the best voice first, simpler ones after it.
let speakShape = 0;

/** One sentence as 16-bit mono samples. */
export async function speak(o: { text: string; voiceKey: string; gender: "female" | "male"; language: string; rate: number }) {
  const name = `${o.language}-Chirp3-HD-${voiceName(o.voiceKey, o.gender)}`;
  const pace = Math.abs(o.rate - 1) > 0.02 ? { speakingRate: Math.max(0.5, Math.min(2, o.rate)) } : {};
  const audio = { audioEncoding: "LINEAR16", sampleRateHertz: SPEECH_RATE };
  const shapes = [
    { voice: { languageCode: o.language, name }, audioConfig: { ...audio, ...pace } },
    { voice: { languageCode: o.language, name }, audioConfig: audio },
    { voice: { languageCode: o.language, ssmlGender: o.gender.toUpperCase() }, audioConfig: { ...audio, ...pace } },
  ];
  for (let i = speakShape; i < shapes.length; i++) {
    try {
      const d = await call<{ audioContent?: string }>("https://texttospeech.googleapis.com/v1/text:synthesize", { input: { text: o.text }, ...shapes[i] }, 15000);
      speakShape = i;
      return wavSamples(Buffer.from(d.audioContent ?? "", "base64"));
    } catch (err) {
      // 400: this voice or setting isn't available here, so try the next shape. Anything else is about the key or the network.
      if (!(err instanceof GoogleVoiceError) || err.status !== 400 || i === shapes.length - 1) throw err;
    }
  }
  throw new GoogleVoiceError(500, "No voice available.");
}

// ---------- What the candidate said ----------

let listenShape = 0;

/** Up to about a minute of 16-bit mono audio as text. */
export async function transcribe(pcm: Buffer, rate: number, language: string) {
  return (await recognize(pcm, rate, language, false)).text;
}

/** The text, and with `times` also when its last word ends, in seconds from the start of the audio. */
export async function recognize(pcm: Buffer, rate: number, language: string, times: boolean): Promise<{ text: string; end?: number }> {
  const base = { encoding: "LINEAR16", sampleRateHertz: rate, languageCode: language, enableAutomaticPunctuation: true, ...(times ? { enableWordTimeOffsets: true } : {}) };
  // "latest_long" is the model for long, natural speech; a few languages only have the default one.
  const shapes = [{ ...base, model: "latest_long" }, base];
  for (let i = listenShape; i < shapes.length; i++) {
    try {
      const d = await call<{ results?: { alternatives?: { transcript?: string; words?: { endTime?: string }[] }[] }[] }>(
        "https://speech.googleapis.com/v1/speech:recognize",
        { config: shapes[i], audio: { content: pcm.toString("base64") } },
        30000,
      );
      listenShape = i;
      const best = (d.results ?? []).map((r) => r.alternatives?.[0]);
      const text = best
        .map((a) => a?.transcript?.trim() ?? "")
        .filter(Boolean)
        .join(" ");
      // Google writes times as "3.400s".
      const ends = best.flatMap((a) => a?.words ?? []).map((w) => parseFloat(w.endTime ?? "")).filter((n) => Number.isFinite(n));
      return { text, end: ends.length ? Math.max(...ends) : undefined };
    } catch (err) {
      if (!(err instanceof GoogleVoiceError) || err.status !== 400 || i === shapes.length - 1) throw err;
    }
  }
  return { text: "" };
}
