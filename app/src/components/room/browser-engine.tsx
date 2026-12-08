"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import type { Engine, EngineOptions, Phase } from "./engine";
import { Ears, type MicStats } from "./cloud-ears";
import { estimate, naturalState, naturalSupported, naturalVoiceFor, speedRatio, synthesize } from "./natural-voice";
import { endsSentence, FIRST_PART, nextBreak, nextTarget, pauseAfter, waitBefore, type Part } from "./voice-plan";

// Minimal Web Speech API typings (not in lib.dom).
interface SRAlternative { transcript: string }
interface SRResult { isFinal: boolean; 0: SRAlternative; length: number }
interface SREvent { resultIndex: number; results: { length: number; [i: number]: SRResult } }
interface SRErrorEvent { error: string }
interface SR {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((e: SREvent) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: SRErrorEvent) => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type SRCtor = new () => SR;

const noopSubscribe = () => () => {};

/** Why the browser can't listen, in plain words. Safari, for one, only offers speech-to-text and the microphone on https pages. */
export function noSpeechNotice() {
  return window.isSecureContext
    ? "This browser can't listen to you. Open Firstround in Chrome, Edge or Safari."
    : "Your browser only allows the microphone on a secure (https) connection or on localhost.";
}

let audioCtx: AudioContext | null = null;

/**
 * Safari only lets a page play speech and read the microphone level after a tap.
 * Call this directly in the click handler that starts the interview, before any await.
 */
export function primeAudio() {
  try {
    audioCtx ??= new AudioContext();
    void audioCtx.resume();
    if (window.speechSynthesis) {
      const u = new SpeechSynthesisUtterance("");
      u.volume = 0;
      window.speechSynthesis.speak(u);
    }
  } catch {}
}

// ----- Natural voice playback (Kokoro audio through Web Audio) -----

let outAnalyser: AnalyserNode | null = null;
let playing: AudioBufferSourceNode | null = null;
/** Bumped to drop sentences from an earlier turn that are still being generated. */
let turnId = 0;

function stopNatural() {
  turnId++;
  try {
    playing?.stop();
  } catch {}
  playing = null;
}

function playSamples(samples: Float32Array<ArrayBuffer>, rate: number, turn: number): Promise<void> {
  if (turn !== turnId) return Promise.resolve();
  const ctx = (audioCtx ??= new AudioContext());
  void ctx.resume();
  if (!outAnalyser) {
    outAnalyser = ctx.createAnalyser();
    outAnalyser.fftSize = 512;
    outAnalyser.connect(ctx.destination);
  }
  const buf = ctx.createBuffer(1, samples.length, rate);
  buf.copyToChannel(samples, 0);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.connect(outAnalyser);
  playing = src;
  return new Promise((resolve) => {
    src.onended = () => {
      if (playing === src) playing = null;
      resolve();
    };
    src.start();
  });
}

/** Kokoro reads "A/B" as "A slash B". */
const forSpeech = (s: string) => s.replace(/\b([A-Z])\/([A-Z])\b/g, "$1 $2");

// Sentences that only acknowledge, move on or coach, rather than set up the question.
const FILLER =
  /^(okay|ok|thanks|thank you|great|good|got it|right|sure|alright|all right|perfect|nice|i see|understood|fair enough|of course|interesting|no problem|no worries|no rush|take your time|good question|(that )?makes sense|that('s| is) (a |an )?(really |very )?(helpful|clear|useful|fair|great|good|interesting|solid|nice)|let'?s (keep going|move on|go on|continue|get back|carry on|switch|turn|go into|dig)|((one|a|quick|small|a small|here'?s a) )?(tip|suggestion)\b)/i;

/**
 * What "Repeat" and "Welcome back" say: the question, with the sentence that sets it up, but without an
 * acknowledgement or a coaching tip in front. A full stop inside a number ("p = 0.04") doesn't end a sentence.
 * Returns the whole text if it asks nothing.
 */
export function questionPart(text: string) {
  const sentences = text.trim().split(/(?<=[.!?…]["')\]]*)\s+/).filter(Boolean);
  const q = sentences.findIndex((x) => x.endsWith("?"));
  if (q < 0) return text.trim();
  // End with the last question: drop a trailing "Take your time." or the words before a cut.
  const last = sentences.findLastIndex((x) => x.endsWith("?"));
  const setup = sentences[q - 1];
  return sentences.slice(setup && !FILLER.test(setup) ? q - 1 : q, last + 1).join(" ");
}

/**
 * Say one line with the interviewer's voice, outside an interview (the sound check).
 * Resolves false when nothing could be played, e.g. the browser blocked audio.
 */
export async function sayLine(
  text: string,
  o: { language: string; voiceHint: "female" | "male"; voiceKey: string; rate: number; natural: boolean },
): Promise<boolean> {
  stopNatural();
  window.speechSynthesis?.cancel();
  const turn = turnId;
  if (o.natural && naturalState().status === "ready") {
    try {
      const ctx = (audioCtx ??= new AudioContext());
      await Promise.race([ctx.resume(), new Promise((r) => setTimeout(r, 800))]);
      if (ctx.state === "running") {
        const a = await synthesize(forSpeech(text), naturalVoiceFor(o.voiceKey, o.voiceHint), o.rate, 0.2, () => turn !== turnId);
        if (turn !== turnId) return false;
        if (a) {
          await playSamples(a.samples, a.rate, turn);
          return true;
        }
      }
    } catch {}
  }
  const synth = window.speechSynthesis;
  if (!synth) return false;
  synth.getVoices();
  return new Promise<boolean>((resolve) => {
    const u = new SpeechSynthesisUtterance(text);
    const v = pickVoice(o.language, o.voiceHint);
    if (v) u.voice = v;
    u.lang = o.language;
    u.rate = o.rate;
    let started = false;
    let settled = false;
    const done = (ok: boolean) => {
      if (settled) return;
      settled = true;
      resolve(ok);
    };
    u.onstart = () => (started = true);
    u.onend = () => done(started);
    u.onerror = () => done(false);
    synth.speak(u);
    // Some browsers never report the end of a sentence.
    setTimeout(() => done(started), 2500 + text.split(/\s+/).length * 450);
  });
}

/** Stop a line started with sayLine. */
export function stopLine() {
  stopNatural();
  window.speechSynthesis?.cancel();
}

/** Where the browser's own recognition listens: wait this long after the last word before treating the answer as finished. */
const SILENCE_MS = 4500;

// With Google's transcription the silence is measured on the microphone itself, with no recognition delay to allow for.
/** After a cut-in that has brought no words yet, it is settled quickly whether it was one: after this much silence… */
const QUIET_END_MS = 1800;
/** …or this much, when the last words leave a sentence open ("and", "because", "um"). */
const QUIET_OPEN_MS = 3200;
/**
 * How much silence ends an answer. People stop for two to four seconds in the middle of an answer to think, and a
 * silence taken for the end cuts them off (until 8 Dec 2026 practice interviews ended an answer after 1.8 seconds).
 * So the wait is long, and longest while the answer is still short; `open` is for last words that leave a sentence
 * open. "Done answering" ends the answer at once.
 */
function quietLimits(spokenMs: number) {
  const end = spokenMs < 20_000 ? 4500 : spokenMs < 45_000 ? 3800 : 3000;
  return { end, open: end + 1500 };
}
const OPEN_END = /\b(and|but|or|so|because|that|which|then|also|like|with|to|of|for|the|a|an|my|our|is|was|were|um+|uh+|er+|hmm+|well)[.,…]*$/i;
/** A cut-in counts as an answer to the interviewer's line, not as more of the previous answer, once this share of the line was heard. */
const HEARD_OUT = 0.85;
const BACKCHANNEL = /^(?:(?:ok(?:ay)?|yes|yeah|yep|mm+|mhm+|uh[- ]?huh|right|sure|thanks|thank you|sorry|hmm+|um+|uh+|oh)[\s.,!?…]*){1,3}$/i;
const wordsOf = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}\s']/gu, " ").split(/\s+/).filter(Boolean);
/** After a cut-in: words that are no answer. A "mm-hm", or the interviewer's own voice picked up by the microphone. */
function noRealSpeech(text: string, line: string) {
  if (!text.trim() || BACKCHANNEL.test(text.trim())) return true;
  const said = wordsOf(text);
  if (said.length < 3) return false;
  const theirs = new Set(wordsOf(line));
  return said.filter((w) => theirs.has(w)).length / said.length >= 0.8;
}
/** How long past the end to wait for the last words, and for Google's check of the silence, to come back. */
const QUIET_TEXT_WAIT_MS = 2500;
/** A silence is checked for words this long before it would end the answer, and never before this much silence… */
const PROBE_LEAD_MS = 1000;
const PROBE_MIN_MS = 1300;
/** …and again every so many seconds for as long as it lasts: soft speech may begin in it at any moment. */
const PROBE_AGAIN_S = 2.5;
/** After this long without a sound, remind the candidate that we are listening. */
const NO_SOUND_HINT_MS = 25_000;
const NO_SOUND_HINT = "Take your time. If you've been speaking, we aren't picking it up: check which microphone your browser uses.";

// Voice names by gender across macOS/iOS (Siri and Premium voices), Edge (Natural voices) and Chrome (Google voices).
const FEMALE = ["Ava", "Zoe", "Allison", "Susan", "Samantha", "Karen", "Moira", "Tessa", "Serena", "Fiona", "Victoria", "Kate", "Aria", "Jenny", "Sonia", "Libby", "Michelle", "Emma", "Google UK English Female", "Google US English", "Amélie", "Anna"];
const MALE = ["Evan", "Tom", "Nathan", "Aaron", "Daniel", "Oliver", "Arthur", "Rishi", "Lee", "Guy", "Ryan", "Christopher", "Eric", "Davis", "Andrew", "Brian", "Google UK English Male", "Thomas", "Markus"];

/** Neural and downloaded voices sound far more natural than the compact defaults. */
function quality(v: SpeechSynthesisVoice) {
  if (/natural|neural/i.test(v.name)) return 3;
  if (/premium|enhanced/i.test(v.name)) return 2;
  if (/google/i.test(v.name) || !v.localService) return 1;
  return 0;
}

function pickVoice(lang: string, hint: "female" | "male") {
  const voices = window.speechSynthesis?.getVoices() ?? [];
  const base = lang.slice(0, 2).toLowerCase();
  const inLang = voices.filter((v) => v.lang.toLowerCase().replace("_", "-").startsWith(base));
  const names = hint === "female" ? FEMALE : MALE;
  const rank = (v: SpeechSynthesisVoice) => names.findIndex((n) => new RegExp(`\\b${n}\\b`).test(v.name));
  const best = (list: SpeechSynthesisVoice[]) =>
    [...list].sort((a, b) => quality(b) - quality(a) || Number(b.lang === lang) - Number(a.lang === lang) || rank(a) - rank(b))[0];
  return best(inLang.filter((v) => rank(v) >= 0)) ?? best(inLang) ?? null;
}

/**
 * Browser voice engine: the /reply stream for the interview itself, with the listening and the voice around it.
 * With a Google key on the server, listening is the microphone recording transcribed by Google (cloud-ears.ts)
 * and the browser's speech recognition is never started. Without a key, the Web Speech API listens and
 * speechSynthesis or the on-device voice speaks.
 * Used when LiveKit isn't configured. Text mode uses it with voice off.
 */
export function BrowserEngine({ opts, voice, children }: { opts: EngineOptions; voice: boolean; children: (e: Engine) => ReactNode }) {
  const [phase, setPhaseState] = useState<Phase>("intro");
  const [interviewerText, setInterviewerText] = useState(opts.lastInterviewerText);
  const [liveText, setLiveText] = useState("");
  // The room shows no captions. When a reply could not be played, its text is the only way to follow.
  const [unheard, setUnheard] = useState(false);
  const [notice, setNotice] = useState<string | undefined>();
  // A gentle hint after a long silence, cleared as soon as we hear the candidate.
  const [hint, setHint] = useState<string | undefined>();
  // Why the last answer or reply didn't go through; shown until the next send.
  const [sendError, setSendError] = useState<string | undefined>();
  const silentRounds = useRef(0);
  const levelRef = useRef(0);
  const phaseRef = useRef<Phase>("intro");
  const recRef = useRef<SR | null>(null);
  const listening = useRef(false);
  const paused = useRef(false);
  const busy = useRef(false);
  const ended = useRef(false);
  const finalText = useRef("");
  const interim = useRef("");
  const lastActivity = useRef(0);
  const speechStart = useRef(0);
  // What the candidate last heard the interviewer say, and the last thing they heard that asked something.
  const lastSaid = useRef(opts.lastInterviewerText);
  const lastAsked = useRef(opts.lastQuestionText || opts.lastInterviewerText);
  const remember = useCallback((text: string) => {
    lastSaid.current = text;
    if (text.includes("?")) lastAsked.current = text;
  }, []);
  // "Take your time." asks nothing: repeat the last question instead.
  const toRepeat = () => {
    const q = questionPart(lastSaid.current);
    return q.includes("?") ? q : questionPart(lastAsked.current || lastSaid.current);
  };
  const pendingTimeUp = useRef(false);
  // Stops the interviewer mid-reply (the candidate sent an answer while they were speaking).
  const cut = useRef<(() => void) | null>(null);
  // An answer typed while the interviewer was speaking, sent as soon as they stop. Shown right away.
  const queued = useRef<string | null>(null);
  const [queuedText, setQueuedText] = useState("");
  // Told whether a queued answer reached the server once it is sent.
  const queuedDelivered = useRef<((ok: boolean) => void) | undefined>(undefined);
  // When the candidate cuts in: what they had heard of the interviewer's reply, sent with their answer.
  const heardBeforeCut = useRef<string | undefined>(undefined);
  const micStream = useRef<MediaStream | null>(null);
  // With a Google key: listens to each answer and has Google transcribe it. The browser's recognition is then not used.
  const ears = useRef<Ears | null>(null);
  const transcribing = useRef(false);
  const earFails = useRef(0);
  // The microphone is never switched off. After an answer ends the recorder starts again at once and goes on while
  // we wait for the reply and while the interviewer speaks ("overhearing"). If the candidate speaks again, the
  // interviewer stops, and what they add joins the answer they were giving (see bargeIn).
  const overhearing = useRef(false);
  // Set when the candidate spoke again while their last words were still being turned into text.
  const resumed = useRef(false);
  // Set when the candidate cut in on a reply that was on its way or being spoken.
  const barged = useRef(false);
  // The answer in progress when the candidate spoke on. `text`: words not sent yet. `continues`: the server already
  // has the beginning and has replied to it, so the rest goes as a continuation and that reply is taken back.
  const carry = useRef<{ text: string; dur: number; continues: boolean; spokenMs: number } | null>(null);
  // How long the answer that was last sent lasted, pieces included.
  const sentMs = useRef(0);
  // The interviewer's current reply in full, to measure how much of it was heard and to say it again after a false alarm.
  const reply = useRef({ text: "", done: false });
  const cutHeard = useRef("");
  // Cut-ins that turned out to hold no words. After two, cutting in is switched off for this interview: the speakers
  // are probably leaking into the microphone, and the interviewer must not keep stopping for their own voice.
  const falseAlarms = useRef(0);
  const overhearOff = useRef(false);
  // How many times the current silence has been checked for words.
  const probed = useRef(0);
  // The microphone's numbers for the answer being sent, for the server's log (see MicStats).
  const micStats = useRef<MicStats | undefined>(undefined);
  const listenSince = useRef(0);
  // Chosen when the interview starts, so the interviewer keeps one voice throughout.
  const natural = useRef(false);
  const optsRef = useRef(opts);
  useEffect(() => {
    optsRef.current = opts;
  }, [opts]);

  // Read browser-only support without a server/client hydration mismatch.
  const SRClass = useSyncExternalStore(
    noopSubscribe,
    () => {
      // Off https, browsers either hide speech recognition (Safari) or refuse the microphone (Chrome).
      if (!window.isSecureContext) return undefined;
      const w = window as unknown as { SpeechRecognition?: SRCtor; webkitSpeechRecognition?: SRCtor };
      return w.SpeechRecognition ?? w.webkitSpeechRecognition;
    },
    // null: not known yet (server render and hydration); undefined: this browser can't listen.
    () => null,
  );
  // With Google's transcription all the browser has to offer is the microphone.
  const micOk = useSyncExternalStore(
    noopSubscribe,
    () => window.isSecureContext && !!navigator.mediaDevices?.getUserMedia,
    () => null,
  );
  const canListen = voice && (opts.cloudEars ? !!micOk || !!SRClass : !!SRClass);
  const cantListen = opts.cloudEars ? micOk === false && !SRClass : SRClass === undefined;

  const setPhase = useCallback((p: Phase) => {
    phaseRef.current = p;
    setPhaseState(p);
  }, []);

  // Orb level: mic loudness while listening, a gentle wave while speaking.
  useEffect(() => {
    let raf = 0;
    let analyser: AnalyserNode | null = null;
    let data: Uint8Array<ArrayBuffer> | null = null;
    const out = new Uint8Array(new ArrayBuffer(512));
    const rms = (a: AnalyserNode, buf: Uint8Array<ArrayBuffer>) => {
      a.getByteTimeDomainData(buf);
      let sum = 0;
      for (const v of buf) sum += ((v - 128) / 128) ** 2;
      return Math.sqrt(sum / buf.length);
    };
    const tick = (t: number) => {
      if (phaseRef.current === "speaking") {
        // The natural voice moves the ring with the real audio; the browser voice gets a gentle wave.
        levelRef.current = playing && outAnalyser ? Math.min(1, rms(outAnalyser, out) * 4) : 0.35 + 0.25 * Math.sin(t / 180) * Math.sin(t / 470);
      } else if (phaseRef.current === "listening" && micStream.current) {
        if (!analyser) {
          const ctx = (audioCtx ??= new AudioContext());
          analyser = ctx.createAnalyser();
          analyser.fftSize = 512;
          ctx.createMediaStreamSource(micStream.current).connect(analyser);
          data = new Uint8Array(new ArrayBuffer(analyser.fftSize));
        }
        levelRef.current = Math.min(1, rms(analyser, data!) * 5);
      } else {
        levelRef.current = 0;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const speakStream = useCallback(
    /** `replay`: a repeat of something already said, so cutting it off changes nothing on the server. */
    async (res: Response, replay = false) => {
      const reader = res.body?.getReader();
      if (!reader) return;
      const dec = new TextDecoder();
      let full = "";
      let buffer = "";
      let pending = 0;
      let streamDone = false;
      let resolve!: () => void;
      const done = new Promise<void>((r) => (resolve = r));
      const useNatural = voice && natural.current && naturalState().status === "ready";
      const voiceObj = voice && !useNatural ? pickVoice(optsRef.current.language, optsRef.current.voiceHint) : null;
      // A new turn: stop the previous one, and clear anything stuck in the browser's speech queue (Chrome can wedge after a long wait).
      stopNatural();
      const turn = turnId;
      if (!replay) reply.current = { text: "", done: false };
      let chain = Promise.resolve();
      const naturalId = naturalVoiceFor(optsRef.current.voiceKey, optsRef.current.voiceHint);
      // "Speaking", and the caption, start with the first sound, not when the text arrives: until then the reply
      // can't be heard, so it can't be interrupted either.
      let audible = false;
      const nowAudible = () => {
        if (audible || turn !== turnId) return;
        audible = true;
        setUnheard(false);
        setPhase("speaking");
        setInterviewerText(full);
      };
      // What the candidate has heard so far, word by word, in case they cut in.
      const heardParts: string[] = [];
      let nowPlaying: { text: string; at: number; ms: number } | null = null;
      const playingPart = (text: string, ms: number) => {
        if (turn !== turnId) return;
        nowPlaying = { text, at: performance.now(), ms };
        nowAudible();
      };
      const partDone = (text: string) => {
        if (turn !== turnId) return;
        heardParts.push(text);
        nowPlaying = null;
      };
      const heardSoFar = () => {
        const words = nowPlaying?.text.split(/\s+/) ?? [];
        const share = nowPlaying ? Math.min(1, (performance.now() - nowPlaying.at) / Math.max(1, nowPlaying.ms)) : 0;
        // Speech isn't evenly spread over a clip, so round down rather than claim a word that wasn't heard.
        const count = share >= 1 ? words.length : Math.floor(words.length * share);
        return [...heardParts, ...words.slice(0, count)].join(" ").trim();
      };
      const speechMs = (text: string) => (text.split(/\s+/).length * 420) / optsRef.current.rate;
      // Chrome can drop the `end` event of an utterance it has garbage-collected: keep them alive.
      const spoken: SpeechSynthesisUtterance[] = [];
      // If the natural voice fails mid-reply, the rest is spoken with the browser's voice.
      const speakFallback = (text: string) =>
        new Promise<void>((done) => {
          const synth = window.speechSynthesis;
          if (!synth) return done();
          const u = new SpeechSynthesisUtterance(text);
          const v = pickVoice(optsRef.current.language, optsRef.current.voiceHint);
          if (v) u.voice = v;
          u.lang = optsRef.current.language;
          u.rate = optsRef.current.rate;
          u.onstart = () => playingPart(text, speechMs(text));
          u.onend = u.onerror = () => {
            partDone(text);
            done();
          };
          spoken.push(u);
          synth.speak(u);
          setTimeout(done, speechMs(text) + 3000);
        });
      // The natural voice: the reply is cut into parts that grow as this device can keep up (see voice-plan.ts).
      // Each part is generated while the one before it plays.
      const parts: (Part & { text: string })[] = [];
      const queuePart = (text: string) => {
        pending++;
        const i = parts.length;
        const part: Part & { text: string } = { text, chars: text.length, endsSentence: endsSentence(text), requestedAt: performance.now() };
        parts.push(part);
        const audio = synthesize(forSpeech(text), naturalId, optsRef.current.rate, pauseAfter(text), () => turn !== turnId);
        void audio.then((a) => {
          part.readyAt = performance.now();
          if (a) part.durMs = (a.samples.length / a.rate) * 1000;
        });
        chain = chain
          .then(async () => {
            const a = await audio;
            if (turn !== turnId) return;
            if (!a) {
              natural.current = false;
              return speakFallback(text);
            }
            // At the start of a sentence, wait if a later part wouldn't arrive in time: the pause lands here, not mid-sentence.
            if (i === 0 || parts[i - 1].endsSentence) {
              const wait = waitBefore(parts, i, performance.now(), estimate, 600);
              if (wait > 150) await new Promise((r) => setTimeout(r, Math.min(wait, i === 0 ? 2500 : 2000)));
              if (turn !== turnId) return;
            }
            playingPart(text, (a.samples.length / a.rate) * 1000);
            await playSamples(a.samples, a.rate, turn);
            partDone(text);
          })
          .catch(() => {})
          .finally(() => {
            pending--;
            if (streamDone && pending <= 0) resolve();
          });
      };
      const planParts = (final: boolean) => {
        for (;;) {
          const last = parts[parts.length - 1];
          const target = last ? nextTarget(last.chars, speedRatio()) : FIRST_PART;
          const at = nextBreak(buffer, target, final, !last);
          if (at <= 0) return;
          const text = buffer.slice(0, at).trim();
          buffer = buffer.slice(at);
          if (text && !cutOff) queuePart(text);
          if (!buffer.trim()) {
            buffer = "";
            return;
          }
        }
      };
      if (voice && window.speechSynthesis) {
        window.speechSynthesis.cancel();
        window.speechSynthesis.resume();
      }
      let begun = false;
      let silent = false;
      let cutOff = false;
      let check: ReturnType<typeof setTimeout> | undefined;
      const interrupted = new Promise<void>((r) => {
        cut.current = () => {
          if (!cutOff) cutHeard.current = heardSoFar();
          // The server saves the whole reply; tell it how much was actually heard. "Repeat" should say only that, too.
          if (!replay && !cutOff) {
            heardBeforeCut.current = heardSoFar();
            if (streamDone) remember(heardBeforeCut.current || lastSaid.current);
          }
          cutOff = true;
          stopNatural();
          window.speechSynthesis?.cancel();
          r();
        };
      });
      // The browser's own voice: one utterance per sentence.
      const sayBrowser = (s: string) => {
        if (cutOff || !voice || !s.trim() || !window.speechSynthesis || silent) return;
        pending++;
        const text = s.trim();
        const u = new SpeechSynthesisUtterance(text);
        if (voiceObj) u.voice = voiceObj;
        u.lang = optsRef.current.language;
        u.rate = optsRef.current.rate;
        u.onstart = () => {
          begun = true;
          playingPart(text, speechMs(text));
        };
        u.onend = u.onerror = () => {
          partDone(text);
          pending--;
          if (streamDone && pending <= 0) resolve();
        };
        spoken.push(u);
        window.speechSynthesis.speak(u);
        // If the browser never starts speaking, carry on with captions instead of waiting.
        check ??= setTimeout(() => {
          if (begun) return;
          silent = true;
          setInterviewerText(full);
          pending = 0;
          window.speechSynthesis.cancel();
          if (streamDone) resolve();
        }, 6000);
      };
      // Stay "thinking" until the first words arrive: replies can take a few seconds.
      setPhase("thinking");
      for (;;) {
        const { value, done: d } = await reader.read();
        if (d) break;
        const chunk = dec.decode(value, { stream: true });
        full += chunk;
        buffer += chunk;
        if (!replay) reply.current.text = full;
        if (!voice || audible || silent) setInterviewerText(full);
        if (useNatural) planParts(false);
        else {
          // Speak each complete sentence as soon as it arrives.
          let m: RegExpMatchArray | null;
          while ((m = buffer.match(/^([\s\S]*?[.!?…])\s+([\s\S]*)$/))) {
            sayBrowser(m[1]);
            buffer = m[2];
          }
        }
      }
      streamDone = true;
      if (!replay) reply.current = { text: full.trim(), done: true };
      if (useNatural) planParts(true);
      else sayBrowser(buffer);
      if (silent) resolve();
      // Cut off: "Repeat" should say what was actually heard, which is also what the server keeps.
      if (!replay) remember(cutOff && heardBeforeCut.current ? heardBeforeCut.current : full.trim());
      // The reply is saved once the stream ends: refresh the transcript while it is still being spoken.
      void optsRef.current.afterReply();
      if (pending <= 0) resolve();
      // Don't rely on `end` events alone: once nothing has been playing for a moment, the interviewer is done.
      let quiet = 0;
      const poll = setInterval(() => {
        const synth = window.speechSynthesis;
        const playingNow = useNatural ? pending > 0 || !!playing : !!synth && (synth.speaking || synth.pending);
        quiet = playingNow ? 0 : quiet + 250;
        if (quiet >= 750) resolve();
      }, 250);
      // Safety net: some browsers never fire `end` for synthesized speech.
      const words = full.split(/\s+/).length;
      const expected = (words * 420) / optsRef.current.rate;
      // The natural voice also needs time to generate each sentence on the device.
      const watchdog = new Promise<void>((r) => setTimeout(r, useNatural ? expected * 2 + 15000 : Math.max(2500, expected + 1500)));
      await Promise.race([done, watchdog, interrupted]);
      clearTimeout(check);
      clearInterval(poll);
      cut.current = null;
      // Nothing was heard (no voice, or it never started): show the reply as text. Not when the candidate cut it off.
      if (!audible && !cutOff) {
        setInterviewerText(full);
        if (voice && full.trim()) setUnheard(true);
      }
    },
    [voice, setPhase, remember],
  );

  const ensureRec = useCallback(() => {
    if (recRef.current || !SRClass) return recRef.current;
    const rec = new SRClass();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = optsRef.current.language;
    rec.onresult = (e) => {
      let tmp = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) finalText.current += `${r[0].transcript.trim()} `;
        else tmp += r[0].transcript;
      }
      interim.current = tmp;
      silentRounds.current = 0;
      setHint(undefined);
      lastActivity.current = Date.now();
      if (!speechStart.current) speechStart.current = Date.now();
      setLiveText(`${finalText.current}${tmp}`.trim());
    };
    rec.onend = () => {
      if (listening.current && !paused.current) setTimeout(() => {
        try {
          rec.start();
        } catch {}
      }, 120);
    };
    rec.onerror = (e) => {
      const stop = (msg: string) => {
        listening.current = false;
        setNotice(msg);
      };
      if (e.error === "not-allowed") stop("Microphone access is blocked. Allow it in your browser's settings for this site, then reload the page.");
      else if (e.error === "service-not-allowed")
        stop("Speech-to-text is turned off on this device. In Safari it needs Siri or Dictation to be on in your system settings.");
      else if (e.error === "audio-capture") stop("We can't find a microphone. Check that one is connected and chosen in your browser.");
      else if (e.error === "network")
        stop("Speech-to-text can't reach its service. Check your connection; some browsers, like Brave, don't offer it. Chrome does.");
      else if (e.error === "language-not-supported") stop("Speech-to-text doesn't support this interview language in your browser.");
      else if (e.error === "no-speech" && ++silentRounds.current >= 3)
        setHint("Take your time. If you've been speaking, we aren't picking it up: check which microphone your browser uses.");
    };
    recRef.current = rec;
    return rec;
  }, [SRClass]);

  const startListening = useCallback(() => {
    if (ended.current) return;
    finalText.current = "";
    interim.current = "";
    silentRounds.current = 0;
    setHint(undefined);
    speechStart.current = 0;
    lastActivity.current = 0;
    setLiveText("");
    if (!canListen) {
      setPhase("listening");
      return;
    }
    listening.current = true;
    listenSince.current = Date.now();
    carry.current = null;
    resumed.current = false;
    // Already recording since the last answer ended: carry on, so a word begun a moment ago isn't clipped.
    if (overhearing.current) overhearing.current = false;
    else ears.current?.begin();
    ears.current?.guard(false);
    ears.current?.hold(paused.current);
    setPhase(paused.current ? "paused" : "listening");
    // The browser's recognition only runs when Google's isn't there.
    if (!paused.current && !ears.current) {
      try {
        ensureRec()?.start();
      } catch {}
    }
  }, [canListen, ensureRec, setPhase]);

  /**
   * The candidate spoke while we waited for the reply or while the interviewer was talking. The interviewer stops and
   * the candidate has the floor. Unless they had heard the reply out, what they say now continues their previous
   * answer: it is sent as a continuation, and the server takes its reply back, so no question is skipped.
   */
  const bargeIn = useCallback(() => {
    const rec = ears.current;
    if (!rec || !overhearing.current) return;
    overhearing.current = false;
    rec.guard(false);
    setHint(undefined);
    // Their last words are still being turned into text: the pieces are joined when that text arrives (see submitNow).
    if (transcribing.current) {
      resumed.current = true;
      return;
    }
    if (!busy.current) return;
    const wasSpeaking = phaseRef.current === "speaking";
    barged.current = true;
    cutHeard.current = "";
    cut.current?.();
    const r = reply.current;
    if (wasSpeaking && r.done && r.text.length > 0 && cutHeard.current.length >= r.text.length * HEARD_OUT) {
      // They heard the reply out and began to answer it: an answer like any other.
      heardBeforeCut.current = undefined;
      carry.current = null;
    } else {
      carry.current = { text: "", dur: 0, continues: true, spokenMs: sentMs.current };
    }
    listening.current = true;
    listenSince.current = Date.now();
    setLiveText("");
    setPhase("listening");
  }, [setPhase]);

  /** Google's listener heard speech start, or returned more words. */
  const onEars = useCallback(() => {
    const rec = ears.current;
    if (rec && overhearing.current) {
      if (rec.status().spoke) bargeIn();
      return;
    }
    if (!rec || !listening.current) return;
    const h = rec.status();
    if (h.spoke) {
      setHint(undefined);
      speechStart.current = h.firstAt;
      lastActivity.current = h.lastAt;
    }
    finalText.current = h.text;
    // "…" stands for speech that isn't text yet.
    setLiveText(h.pending || (h.spoke && !h.text) ? `${h.text} …`.trim() : h.text);
  }, [bargeIn]);

  const stopListening = useCallback(() => {
    listening.current = false;
    overhearing.current = false;
    ears.current?.guard(false);
    ears.current?.cancel();
    try {
      recRef.current?.stop();
    } catch {}
  }, []);

  const queue = useCallback((text: string) => {
    queued.current = text;
    setQueuedText(text);
  }, []);
  const takeQueued = useCallback(() => {
    const next = queued.current;
    queued.current = null;
    setQueuedText("");
    return next;
  }, []);

  const send = useCallback(
    /** `delivered` learns whether the answer reached the server, so a typed answer can go back in the box if not. */
    async (text: string, durationMs?: number, timeUp?: boolean, delivered?: (ok: boolean) => void, continues?: boolean): Promise<void> => {
      if (busy.current || ended.current) return delivered?.(false);
      busy.current = true;
      barged.current = false;
      sentMs.current = (continues ? sentMs.current : 0) + (durationMs ?? 0);
      const rec = ears.current;
      if (rec && voice && !overhearOff.current && !timeUp) {
        // The microphone stays on (see `overhearing`).
        listening.current = false;
        if (!overhearing.current) rec.begin();
        overhearing.current = true;
        rec.guard(true);
      } else stopListening();
      setPhase("thinking");
      setLiveText(text);
      setHint(undefined);
      setSendError(undefined);
      const heard = heardBeforeCut.current;
      heardBeforeCut.current = undefined;
      let res: Response | null = null;
      try {
        res = await fetch(`/api/interviews/${optsRef.current.id}/reply`, {
          method: "POST",
          body: JSON.stringify({ text, clientTurnId: crypto.randomUUID(), durationMs, code: optsRef.current.getCode(), timeUp, heard, continues, mic: micStats.current }),
        });
      } catch {}
      if (!res?.ok) {
        // Never read an error page aloud. Keep what was heard before a cut-in for the retry.
        heardBeforeCut.current = heard;
        delivered?.(false);
        if (barged.current) {
          // The candidate is speaking again: these words go out with the rest of the answer.
          carry.current = { text, dur: durationMs ?? 0, continues: !!continues, spokenMs: sentMs.current };
        } else {
          setLiveText("");
          setSendError("Your answer didn't reach us. Check your connection, then say it again.");
        }
      } else {
        delivered?.(true);
        try {
          // Cut in on before the first word: the reply is read to its end (the server saves it then), never spoken.
          if (barged.current) reply.current = { text: (await res.text()).trim(), done: true };
          else await speakStream(res);
        } catch {
          if (!barged.current) setSendError("The connection dropped while the interviewer was replying. Your answer is saved; you can ask them to repeat.");
        }
      }
      busy.current = false;
      if (barged.current) {
        barged.current = false;
        // The candidate has the floor. If they are adding to their answer, the reply is taken back when they finish.
        if (carry.current) return;
        if (await optsRef.current.afterReply()) {
          ended.current = true;
          stopListening();
          setPhase("ended");
        }
        return;
      }
      const done = await optsRef.current.afterReply();
      if (done) {
        ended.current = true;
        stopListening();
        setPhase("ended");
      } else if (pendingTimeUp.current) {
        pendingTimeUp.current = false;
        return send("", undefined, true);
      } else {
        const next = takeQueued();
        if (next) return send(next, undefined, undefined, queuedDelivered.current);
        startListening();
      }
    },
    [speakStream, startListening, stopListening, setPhase, takeQueued, voice],
  );

  /**
   * A cut-in that held no words of the candidate's: say the reply again from the start, as if nothing had happened.
   * The server has not been told anything, so the interview is where that reply left it.
   */
  const falseAlarm = useCallback(async () => {
    carry.current = null;
    // The reply is about to be heard in full after all.
    heardBeforeCut.current = undefined;
    if (++falseAlarms.current >= 2) overhearOff.current = true;
    busy.current = true;
    barged.current = false;
    const rec = ears.current;
    if (rec && !overhearOff.current) {
      listening.current = false;
      if (!overhearing.current) rec.begin();
      overhearing.current = true;
      rec.guard(true);
    } else stopListening();
    const line = reply.current.text;
    try {
      if (line) await speakStream(new Response(line), true);
    } catch {}
    busy.current = false;
    if (barged.current) {
      barged.current = false;
      if (carry.current) return;
    } else if (line) remember(line);
    if (await optsRef.current.afterReply()) {
      ended.current = true;
      stopListening();
      setPhase("ended");
    } else if (!listening.current) startListening();
  }, [speakStream, startListening, stopListening, setPhase, remember]);
  const falseAlarmRef = useRef(falseAlarm);
  useEffect(() => {
    falseAlarmRef.current = falseAlarm;
  }, [falseAlarm]);

  const submitNow = useCallback(() => {
    if (transcribing.current) return;
    const rec = ears.current;
    if (rec && !busy.current && listening.current) {
      const h = rec.status();
      const prev = carry.current;
      if (!h.spoke && !prev) return;
      const dur = (prev?.dur ?? 0) + (h.firstAt ? Math.max(0, h.lastAt - h.firstAt) : 0);
      // The last words are usually at Google already; wait for them, then send the whole answer.
      transcribing.current = true;
      listening.current = false;
      resumed.current = false;
      setPhase("thinking");
      setLiveText(h.text || "…");
      micStats.current = rec.stats();
      const finished = rec.finish();
      // The recorder starts again at once, so nothing said from here on is lost.
      if (!overhearOff.current) {
        rec.begin();
        rec.guard(true);
        overhearing.current = true;
      }
      void finished.then((r) => {
        transcribing.current = false;
        if (ended.current || busy.current) return;
        const wentOn = resumed.current;
        resumed.current = false;
        const keepListening = () => {
          listening.current = true;
          listenSince.current = Date.now();
          setLiveText("");
          setPhase("listening");
        };
        if (!("text" in r)) {
          // Google refused or didn't answer twice in a row: use the browser's recognition, if it has one, for the rest.
          if (++earFails.current >= 2 && SRClass) {
            rec.close();
            ears.current = null;
            overhearing.current = false;
          }
          setSendError("We couldn't turn that answer into text. Please say it again.");
          return wentOn && ears.current ? keepListening() : startListening();
        }
        earFails.current = 0;
        const text = [prev?.text, r.text].filter(Boolean).join(" ");
        // They went on speaking while this was turned into text: keep it, and wait for the rest.
        if (wentOn) {
          carry.current = { text, dur, continues: !!prev?.continues, spokenMs: (prev?.spokenMs ?? 0) + dur - (prev?.dur ?? 0) };
          return keepListening();
        }
        carry.current = null;
        // They cut in, but with no words of their own (a cough, a "mm-hm", the interviewer's voice in the microphone).
        if (prev?.continues && noRealSpeech(text, reply.current.text)) return void falseAlarmRef.current();
        // Sound without words in it: keep listening.
        if (!text) return startListening();
        return send(text, dur || undefined, undefined, undefined, prev?.continues);
      });
      return;
    }
    const text = `${finalText.current}${interim.current}`.trim();
    if (!text) return;
    void send(text, speechStart.current ? Math.max(0, lastActivity.current - speechStart.current) : undefined);
  }, [send, startListening, setPhase, SRClass]);

  // Auto-submit after a patient silence.
  useEffect(() => {
    const t = setInterval(() => {
      if (!listening.current || paused.current || busy.current || transcribing.current) return;
      const rec = ears.current;
      if (rec) {
        const h = rec.status();
        const held = carry.current;
        if (!h.spoke) {
          // Words kept from before a noise that turned out to be nothing: they are the answer.
          if (held?.text) return submitNow();
          if (Date.now() - listenSince.current > NO_SOUND_HINT_MS) setHint(NO_SOUND_HINT);
          return;
        }
        // A part of the answer is lost: say so now, not after two more minutes of talking.
        if (h.failed) return submitNow();
        const spokenMs = (held?.spokenMs ?? 0) + (h.firstAt ? Math.max(0, h.lastAt - h.firstAt) : 0);
        // A cut-in that has produced no words: decide quickly whether it was one, so the interviewer can go on.
        const wordless = !!held?.continues && !held.text && !h.pending && !h.text.trim();
        const quiet = wordless ? { end: QUIET_END_MS, open: QUIET_OPEN_MS } : quietLimits(spokenMs);
        // Loudness can take soft speech for silence. Before a silence ends the answer it is checked (see Ears.probe):
        // if it holds words, the recorder moves "last heard" forward and the silence starts over.
        if (h.quietMs < Math.max(PROBE_MIN_MS, quiet.end - PROBE_LEAD_MS)) probed.current = 0;
        else if (rec.probe(probed.current ? PROBE_AGAIN_S : undefined)) probed.current++;
        if (h.quietMs < quiet.end) return;
        if (h.pending && h.quietMs < quiet.end + QUIET_TEXT_WAIT_MS) return;
        if (!h.pending) {
          const words = h.text.split(/\s+/).filter(Boolean).length;
          // After a cut-in, or with words already kept: let submitNow sort out what there is.
          if (held && words < 2) return submitNow();
          // A cough or a noise, with no words in it.
          if (!words) {
            rec.forget();
            listenSince.current = Date.now();
            return setLiveText("");
          }
          // One stray word isn't sent on its own; "Done" still sends it.
          if (words < 2) return;
          if (h.quietMs < quiet.open && OPEN_END.test(h.text)) return;
        }
        // The last look before the answer ends: a sound since the check that is not accounted for (a sentence begun
        // softly a moment ago) is checked first. Not forever: in a room that never goes quiet, the answer ends anyway.
        if (h.quietMs < quiet.open + QUIET_TEXT_WAIT_MS && !rec.settled()) return;
        return submitNow();
      }
      // One stray word (a cough or background noise misheard) isn't sent on its own; "Done" still sends it.
      const words = `${finalText.current}${interim.current}`.trim().split(/\s+/).filter(Boolean).length;
      if (words >= 2 && lastActivity.current && Date.now() - lastActivity.current > SILENCE_MS) submitNow();
    }, 200);
    return () => clearInterval(t);
  }, [submitNow]);

  useEffect(() => {
    // React's development mode mounts, unmounts and remounts once: undo the "ended" from that first unmount,
    // or the room never listens again after the opening.
    ended.current = false;
    return () => {
      ended.current = true;
      listening.current = false;
      try {
        recRef.current?.abort();
      } catch {}
      window.speechSynthesis?.cancel();
      stopNatural();
      ears.current?.close();
      ears.current = null;
      micStream.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const engine: Engine = useMemo(
    () => ({
      kind: voice ? "browser" : "text",
      phase,
      interviewerText,
      unheard,
      liveText,
      queuedText,
      levelRef,
      canListen,
      autoTurns: false,
      notice: notice ?? sendError ?? (voice && cantListen ? noSpeechNotice() : hint),
      async start(options) {
        natural.current = voice && opts.naturalVoice && naturalSupported(opts.language) && naturalState().status === "ready" && options?.natural !== false;
        // Busy until the opening has been spoken: anything typed meanwhile waits for it.
        busy.current = true;
        setPhase("thinking");
        if (canListen) {
          try {
            // Echo cancellation keeps the interviewer's voice out of the microphone, which stays on while they speak.
            micStream.current = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
          } catch {
            setNotice("Microphone access is blocked. Allow it in your browser's settings for this site, then reload the page.");
          }
          if (opts.cloudEars && micStream.current && !ears.current) {
            try {
              ears.current = new Ears(micStream.current, opts.language, onEars);
            } catch {
              // No recorder in this browser: its own recognition takes over, where it exists.
              if (!SRClass) setNotice("We can't record your microphone in this browser. Open Firstround in Chrome, Edge or Safari.");
            }
          }
        }
        // Warm up the voice list (Chrome loads it lazily).
        window.speechSynthesis?.getVoices();
        const listenOrSend = () => {
          busy.current = false;
          const next = takeQueued();
          if (next) void send(next, undefined, undefined, queuedDelivered.current);
          else startListening();
        };
        if (opts.resuming && lastSaid.current) {
          const text = `Welcome back. ${toRepeat()}`;
          await speakStream(new Response(text), true);
          listenOrSend();
          return;
        }
        try {
          const res = await fetch(`/api/interviews/${opts.id}/reply`, { method: "POST", body: JSON.stringify({ text: "" }) });
          await speakStream(res);
        } catch {
          setInterviewerText("We couldn't reach the interviewer. Please check your connection and reload.");
          setUnheard(true);
        }
        listenOrSend();
      },
      pause() {
        paused.current = true;
        ears.current?.hold(true);
        try {
          recRef.current?.stop();
        } catch {}
        if (phaseRef.current === "listening") setPhase("paused");
      },
      resume() {
        paused.current = false;
        ears.current?.hold(false);
        lastActivity.current = Date.now();
        listenSince.current = Date.now();
        if (phaseRef.current === "paused") {
          setPhase("listening");
          if (canListen && listening.current && !ears.current) {
            try {
              ensureRec()?.start();
            } catch {}
          }
        }
      },
      submitNow,
      sendText(text: string) {
        return new Promise<boolean>((delivered) => {
          // While the interviewer has the floor, the answer waits (and shows) until they stop; if they are speaking, stop them now.
          if (busy.current) {
            queuedDelivered.current?.(false);
            queuedDelivered.current = delivered;
            queue(text);
            if (phaseRef.current === "speaking") cut.current?.();
            return;
          }
          void send(text, undefined, undefined, delivered);
        });
      },
      async repeat() {
        if (!lastSaid.current || busy.current) return;
        busy.current = true;
        const wasListening = listening.current;
        stopListening();
        setLiveText("");
        await speakStream(new Response(toRepeat()), true);
        busy.current = false;
        const next = takeQueued();
        if (next) void send(next, undefined, undefined, queuedDelivered.current);
        else if (wasListening || phaseRef.current === "speaking") startListening();
      },
      timeUp() {
        if (ended.current) return;
        if (busy.current) {
          pendingTimeUp.current = true;
          return;
        }
        const partial = `${finalText.current}${interim.current}`.trim();
        void send(partial, undefined, true);
      },
      stop() {
        ended.current = true;
        stopListening();
        ears.current?.cancel();
        stopNatural();
        window.speechSynthesis?.cancel();
        setPhase("ended");
      },
    }),
    [phase, interviewerText, unheard, liveText, queuedText, canListen, cantListen, notice, sendError, hint, SRClass, voice, onEars, opts.resuming, opts.id, opts.naturalVoice, opts.language, opts.cloudEars, speakStream, startListening, stopListening, submitNow, send, ensureRec, setPhase, queue, takeQueued],
  );

  return <>{children(engine)}</>;
}
