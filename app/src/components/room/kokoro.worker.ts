/// <reference lib="webworker" />
/**
 * The interviewer's natural voice: Kokoro (open source, Apache-2.0) running on
 * the candidate's own device. Runs in a worker so speech is generated without
 * blocking the call. The model downloads once and the browser caches it.
 *
 * It needs WebGPU: there it speaks faster than real time (about 0.7× on an
 * M-series Mac), while the WebAssembly fallback is 2–3× slower than real time,
 * too slow for a conversation. Without WebGPU the browser's own voice is used.
 */
import { KokoroTTS } from "kokoro-js";

type Voice = NonNullable<Parameters<KokoroTTS["generate"]>[1]>["voice"];
type In = { type: "load" } | { type: "speak"; id: number; text: string; voice: Voice; speed: number; tail: number };

const MODEL = "onnx-community/Kokoro-82M-v1.0-ONNX";
/** fp32 is what kokoro-js recommends on WebGPU (about 330 MB). fp16 halves the download but sounds clearly worse, so don't switch. */
const DTYPE = "fp32";
const scope = self as unknown as DedicatedWorkerGlobalScope;

/** Different lengths, so the GPU has prepared for short and long sentences before the call starts. */
const WARM_UP = ["Hello.", "Thanks, that's helpful.", "Could you walk me through how you would approach this, and what you would want to know first?"];

/**
 * Kokoro pads each clip with about 0.4 s of silence before the speech and 0.6 s after.
 * Keep 0.05 s before and `tail` seconds after, so consecutive clips sound like one person talking.
 */
function trim(x: Float32Array, rate: number, tail: number): Float32Array<ArrayBuffer> {
  const win = Math.round(rate / 100);
  const loud = (from: number) => {
    for (let i = Math.max(0, from); i < Math.min(x.length, from + win); i++) if (Math.abs(x[i]) > 0.003) return true;
    return false;
  };
  let a = 0;
  while (a < x.length && !loud(a)) a += win;
  let b = x.length;
  while (b > a && !loud(b - win)) b -= win;
  const out = a >= b ? x.slice() : x.slice(Math.max(0, a - Math.round(rate * 0.05)), Math.min(x.length, b + Math.round(rate * tail)));
  // The model sometimes peaks just above full scale, which clicks on playback: scale those clips down a little.
  let peak = 0;
  for (const v of out) peak = Math.max(peak, Math.abs(v));
  if (peak > 0.95) for (let i = 0; i < out.length; i++) out[i] *= 0.95 / peak;
  return out;
}

let tts: KokoroTTS | null = null;
let loading: Promise<void> | null = null;
// One sentence at a time: the model isn't built for parallel runs.
let queue: Promise<void> = Promise.resolve();

async function load() {
  const gpu = (navigator as unknown as { gpu?: { requestAdapter(): Promise<unknown> } }).gpu;
  if (!gpu || !(await gpu.requestAdapter().catch(() => null))) {
    scope.postMessage({ type: "unsupported" });
    return;
  }
  const files = new Map<string, { loaded: number; total: number }>();
  tts = await KokoroTTS.from_pretrained(MODEL, {
    dtype: DTYPE,
    device: "webgpu",
    progress_callback: (p) => {
      if (p.status !== "progress") return;
      files.set(p.file, { loaded: p.loaded, total: p.total });
      let loaded = 0;
      let total = 0;
      for (const f of files.values()) {
        loaded += f.loaded;
        total += f.total;
      }
      scope.postMessage({ type: "progress", loaded, total });
    },
  });
  // Warm up so the first real sentences aren't slow. The last one gives a first measure of this device's speed.
  let msPerChar = 0;
  for (const text of WARM_UP) {
    const t0 = performance.now();
    await tts.generate(text, { voice: "af_heart" });
    msPerChar = (performance.now() - t0) / text.length;
  }
  scope.postMessage({ type: "ready", msPerChar });
}

// A GPU failure inside the model can surface as an unhandled error, leaving the sentence unanswered: report it.
scope.addEventListener("unhandledrejection", (e) => scope.postMessage({ type: "error", message: String(e.reason) }));

scope.onmessage = (e: MessageEvent<In>) => {
  const m = e.data;
  if (m.type === "load") {
    loading ??= load().catch((err) => {
      loading = null;
      scope.postMessage({ type: "error", message: String(err) });
    });
    return;
  }
  queue = queue.then(async () => {
    try {
      if (!tts) throw new Error("The voice isn't loaded yet.");
      const audio = await tts.generate(m.text, { voice: m.voice, speed: m.speed });
      const samples = trim(audio.audio, audio.sampling_rate, m.tail);
      scope.postMessage({ type: "audio", id: m.id, samples, rate: audio.sampling_rate }, [samples.buffer]);
    } catch (err) {
      scope.postMessage({ type: "audio", id: m.id, error: String(err) });
    }
  });
};
