/**
 * Client side of the natural interviewer voice (see kokoro.worker.ts).
 * One worker per tab, kept across page changes, so the voice can start loading
 * on the invitation and be ready in the call.
 */

/** "unsupported": no WebGPU on this device, so the browser's own voice is used. */
export type NaturalStatus = "idle" | "loading" | "ready" | "error" | "unsupported";
export interface NaturalState {
  status: NaturalStatus;
  /** 0–1 while downloading. */
  progress: number;
}

const FEMALE = ["af_heart", "af_bella"] as const;
const MALE = ["am_michael", "am_fenrir", "am_puck"] as const;

let worker: Worker | null = null;
let state: NaturalState = { status: "idle", progress: 0 };
const listeners = new Set<() => void>();
const waiting = new Map<number, (r: { samples?: Float32Array<ArrayBuffer>; rate?: number; error?: string }) => void>();
let nextId = 1;
// Sentences go to the worker one at a time, so each one's time limit covers its own generation only.
let line: Promise<unknown> = Promise.resolve();
// Running measures of this device: generation time, and length of speech, per character of text.
let genMsPerChar = 40;
let audioMsPerChar = 70;
const blend = (old: number, now: number) => old * 0.6 + now * 0.4;

/** How long a text of this many characters will take to generate, and how long it will play. */
export function estimate(chars: number) {
  return { genMs: genMsPerChar * chars, audioMs: audioMsPerChar * chars };
}

/** Generation time ÷ speaking time on this device: below 1, it speaks faster than it can talk. */
export const speedRatio = () => genMsPerChar / audioMsPerChar;

function set(next: Partial<NaturalState>) {
  state = { ...state, ...next };
  listeners.forEach((fn) => fn());
}

export const naturalState = () => state;

// ---------- Google voice (when the server has a key): same interface, nothing to download ----------

let cloud = false;
let cloudLanguage = "en-US";
let cloudFails = 0;

/** Speak with the server's Google voice instead of the on-device model. Safe to call many times. */
export function enableCloudVoice(language: string) {
  if (typeof window === "undefined") return;
  cloudLanguage = language;
  if (cloud) return;
  cloud = true;
  cloudFails = 0;
  // A sentence comes back in well under a second.
  genMsPerChar = 8;
  worker?.terminate();
  worker = null;
  set({ status: "ready", progress: 1 });
}

export const cloudVoiceOn = () => cloud;

async function cloudSynthesize(text: string, voice: string, speed: number, tail: number, skip?: () => boolean): Promise<Audio | null> {
  if (state.status !== "ready" || skip?.()) return null;
  const t0 = performance.now();
  try {
    const res = await fetch("/api/voice/speak", {
      method: "POST",
      body: JSON.stringify({ text, voiceKey: voice, gender: voice.startsWith("af_") ? "female" : "male", language: cloudLanguage, rate: speed }),
      signal: AbortSignal.timeout(8000 + text.length * 20),
    });
    if (!res.ok) throw new Error(String(res.status));
    const rate = Number(res.headers.get("x-sample-rate")) || 24000;
    const bytes = await res.arrayBuffer();
    const pcm = new Int16Array(bytes, 0, Math.floor(bytes.byteLength / 2));
    if (!pcm.length) throw new Error("empty");
    // The pause after the sentence is added here, as silence.
    const samples = new Float32Array(pcm.length + Math.round(tail * rate));
    for (let i = 0; i < pcm.length; i++) samples[i] = pcm[i] / 32768;
    cloudFails = 0;
    genMsPerChar = blend(genMsPerChar, (performance.now() - t0) / text.length);
    audioMsPerChar = blend(audioMsPerChar, ((pcm.length / rate) * 1000) / text.length);
    return { samples, rate };
  } catch {
    // The caller says this sentence with the browser's voice. Twice in a row: stop asking Google for this visit.
    if (++cloudFails >= 2) set({ status: "error" });
    return null;
  }
}
const SERVER_STATE: NaturalState = { status: "idle", progress: 0 };
export const serverNaturalState = () => SERVER_STATE;
export function subscribeNatural(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/**
 * Safari and every browser on iOS run WebKit, whose WebGPU can't run the voice model reliably yet
 * (in our tests it stalled after two sentences), so they keep the browser's own voice.
 */
function webkit() {
  const ua = navigator.userAgent;
  return /iPhone|iPad|iPod/.test(ua) || (/AppleWebKit/.test(ua) && !/Chrome|Chromium|Edg|OPR/.test(ua));
}

/** English only for now; other languages keep the browser's voice. Safe to call while rendering on the server. */
export const naturalLanguage = (language: string) => language.toLowerCase().startsWith("en");

export const naturalSupported = (language: string) =>
  cloud ||
  (naturalLanguage(language) && typeof WebAssembly !== "undefined" && typeof Worker !== "undefined" && !webkit());

let retries = 0;

/** The device stopped producing speech: every waiting sentence falls back to the browser's voice. */
function fail() {
  // A stalled worker can't be trusted again; a later load starts a fresh one.
  worker?.terminate();
  worker = null;
  for (const done of waiting.values()) done({});
  waiting.clear();
  // The download is large and the connection sometimes drops: try again a couple of times. Finished files stay cached.
  if (state.status === "loading" && retries < 2) {
    retries++;
    setTimeout(startWorker, 1500);
    return;
  }
  set({ status: "error" });
}

/** Start downloading the voice (once per tab). Safe to call many times. */
export function loadNaturalVoice() {
  if (cloud) return;
  if (typeof window === "undefined" || state.status === "loading" || state.status === "ready" || state.status === "unsupported") return;
  if (!("gpu" in navigator) || webkit()) return set({ status: "unsupported" });
  retries = 0;
  set({ status: "loading", progress: 0 });
  startWorker();
}

function startWorker() {
  try {
    worker ??= new Worker(new URL("./kokoro.worker.ts", import.meta.url), { type: "module" });
  } catch {
    return set({ status: "error" });
  }
  worker.onmessage = (e: MessageEvent) => {
    const m = e.data;
    if (m.type === "progress") set({ progress: m.total ? Math.min(1, m.loaded / m.total) : 0 });
    else if (m.type === "ready") {
      // The warm-up runs on an idle page; during a call generation measured about 1.5× slower, so start from that.
      if (m.msPerChar > 0) genMsPerChar = m.msPerChar * 1.5;
      set({ status: "ready", progress: 1 });
    } else if (m.type === "error") fail();
    else if (m.type === "unsupported") set({ status: "unsupported" });
    else if (m.type === "audio") {
      waiting.get(m.id)?.(m);
      waiting.delete(m.id);
    }
  };
  worker.onerror = fail;
  worker.postMessage({ type: "load" });
}

/** A stable voice per interviewer, so the same person always sounds the same. */
export function naturalVoiceFor(key: string, hint: "female" | "male") {
  const list = hint === "female" ? FEMALE : MALE;
  let h = 0;
  for (const c of key) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return list[h % list.length];
}

type Audio = { samples: Float32Array<ArrayBuffer>; rate: number };

/**
 * Generate one sentence. Resolves null if the voice can't produce it (the caller then uses the browser's voice),
 * or if `skip()` says it's no longer wanted by the time its turn comes.
 */
export function synthesize(text: string, voice: string, speed: number, tail: number, skip?: () => boolean): Promise<Audio | null> {
  const run = (): Promise<Audio | null> => {
    if (!worker || state.status !== "ready" || skip?.()) return Promise.resolve(null);
    const id = nextId++;
    const t0 = performance.now();
    return new Promise((resolve) => {
      // Generation runs faster than real time; if the device hasn't answered well past that, it has stalled.
      const timer = setTimeout(() => {
        if (waiting.delete(id)) fail();
        resolve(null);
      }, 6000 + text.length * 100);
      waiting.set(id, (r) => {
        clearTimeout(timer);
        if (!r.samples || !r.rate) return resolve(null);
        genMsPerChar = blend(genMsPerChar, (performance.now() - t0) / text.length);
        audioMsPerChar = blend(audioMsPerChar, ((r.samples.length / r.rate) * 1000) / text.length);
        resolve({ samples: r.samples, rate: r.rate });
      });
      worker!.postMessage({ type: "speak", id, text, voice, speed, tail });
    });
  };
  const result = line.then(cloud ? () => cloudSynthesize(text, voice, speed, tail, skip) : run);
  line = result;
  return result;
}
