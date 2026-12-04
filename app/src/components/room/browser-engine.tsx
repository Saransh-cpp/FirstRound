"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import type { Engine, EngineOptions, Phase } from "./engine";
import { estimate, naturalState, naturalSupported, naturalVoiceFor, synthesize } from "./natural-voice";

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
    ? "This browser can't turn speech into text, so you'll type your answers. The interviewer will still speak. Chrome, Edge and Safari can."
    : "Your browser only allows the microphone on a secure (https) connection, so you'll type your answers. The interviewer will still speak.";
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

/**
 * The natural voice speaks sentences longer than SPLIT_OVER characters in parts of about PART characters,
 * split at commas and colons, so each part is ready before the one before it has finished playing.
 */
const SPLIT_OVER = 130;
const PART = 100;

export function clauses(s: string): string[] {
  if (s.length <= SPLIT_OVER) return [s];
  const out: string[] = [];
  let cur = "";
  for (const piece of s.split(/(?<=[,;:\u2014\u2013])\s+/)) {
    if (cur && cur.length >= 30 && cur.length + 1 + piece.length > PART) {
      out.push(cur);
      cur = piece;
    } else cur = cur ? `${cur} ${piece}` : piece;
  }
  // A short tail sounds clipped on its own: keep it with the part before.
  if (out.length && cur.length < 25) out[out.length - 1] += ` ${cur}`;
  else out.push(cur);
  return out;
}

/** Wait this long after the last word before treating the answer as finished. Patient on purpose. */
const SILENCE_MS = 2400;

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
 * Browser voice engine: Web Speech API for listening, speechSynthesis for the
 * interviewer's voice, and the /reply stream for the interview itself.
 * Used when LiveKit isn't configured. Text mode uses it with voice off.
 */
export function BrowserEngine({ opts, voice, children }: { opts: EngineOptions; voice: boolean; children: (e: Engine) => ReactNode }) {
  const [phase, setPhaseState] = useState<Phase>("intro");
  const [interviewerText, setInterviewerText] = useState(opts.lastInterviewerText);
  const [liveText, setLiveText] = useState("");
  const [notice, setNotice] = useState<string | undefined>();
  // A gentle hint after a long silence, cleared as soon as we hear the candidate.
  const [hint, setHint] = useState<string | undefined>();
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
  const lastSaid = useRef(opts.lastInterviewerText);
  const pendingTimeUp = useRef(false);
  // Stops the interviewer mid-reply (the candidate sent an answer while they were speaking).
  const cut = useRef<(() => void) | null>(null);
  // An answer typed while the interviewer was speaking, sent as soon as they stop. Shown right away.
  const queued = useRef<string | null>(null);
  const [queuedText, setQueuedText] = useState("");
  const micStream = useRef<MediaStream | null>(null);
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
  const canListen = voice && !!SRClass;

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
    async (res: Response) => {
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
      let chain = Promise.resolve();
      const naturalId = naturalVoiceFor(optsRef.current.voiceKey, optsRef.current.voiceHint);
      // "Speaking", and the caption, start with the first sound, not when the text arrives: until then the reply
      // can't be heard, so it can't be interrupted either.
      let audible = false;
      const nowAudible = () => {
        if (audible || turn !== turnId) return;
        audible = true;
        setPhase("speaking");
        setInterviewerText(full);
      };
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
          u.onstart = nowAudible;
          u.onend = u.onerror = () => done();
          spoken.push(u);
          synth.speak(u);
          setTimeout(done, (text.split(/\s+/).length * 420) / optsRef.current.rate + 3000);
        });
      // Each part is generated while the one before it plays.
      // A sentence split at commas should flow without a pause in the middle: before its first part plays, wait a moment
      // if the later parts won't be ready in time. A pause between sentences sounds natural; one mid-sentence doesn't.
      const headStart = async (firstMs: number, rest: { text: string; ready: boolean }[]) => {
        let startsAt = firstMs;
        let readyAt = 0;
        let wait = 0;
        for (const p of rest) {
          const e = estimate(p.text);
          if (!p.ready) readyAt += e.genMs;
          wait = Math.max(wait, readyAt - startsAt);
          startsAt += e.audioMs;
        }
        if (wait > 200) await new Promise((r) => setTimeout(r, Math.min(wait, 2500)));
      };
      const sayNatural = (s: string) => {
        const sentence = clauses(s.trim()).map((text) => ({ text, ready: false }));
        sentence.forEach((part, i) => {
          pending++;
          // A comma split gets a short pause, the end of a sentence a longer one.
          const tail = i < sentence.length - 1 ? 0.12 : 0.3;
          const audio = synthesize(part.text, naturalId, optsRef.current.rate, tail, () => turn !== turnId);
          void audio.then(() => (part.ready = true));
          chain = chain
            .then(async () => {
              const a = await audio;
              if (turn !== turnId) return;
              if (!a) {
                natural.current = false;
                return speakFallback(part.text);
              }
              if (i === 0 && sentence.length > 1) await headStart((a.samples.length / a.rate) * 1000, sentence.slice(1));
              if (turn !== turnId) return;
              nowAudible();
              return playSamples(a.samples, a.rate, turn);
            })
            .catch(() => {})
            .finally(() => {
              pending--;
              if (streamDone && pending <= 0) resolve();
            });
        });
      };
      if (voice && window.speechSynthesis) {
        window.speechSynthesis.cancel();
        window.speechSynthesis.resume();
      }
      let heard = false;
      let silent = false;
      let cutOff = false;
      let check: ReturnType<typeof setTimeout> | undefined;
      const interrupted = new Promise<void>((r) => {
        cut.current = () => {
          cutOff = true;
          stopNatural();
          window.speechSynthesis?.cancel();
          r();
        };
      });
      const say = (s: string) => {
        if (cutOff || !s.trim()) return;
        if (useNatural) return sayNatural(s);
        if (!voice || !s.trim() || !window.speechSynthesis || silent) return;
        pending++;
        const u = new SpeechSynthesisUtterance(s.trim());
        if (voiceObj) u.voice = voiceObj;
        u.lang = optsRef.current.language;
        u.rate = optsRef.current.rate;
        u.onstart = () => {
          heard = true;
          nowAudible();
        };
        u.onend = u.onerror = () => {
          pending--;
          if (streamDone && pending <= 0) resolve();
        };
        spoken.push(u);
        window.speechSynthesis.speak(u);
        // If the browser never starts speaking, carry on with captions instead of waiting.
        check ??= setTimeout(() => {
          if (heard) return;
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
        if (!voice || audible || silent) setInterviewerText(full);
        // Speak each complete sentence as soon as it arrives.
        let m: RegExpMatchArray | null;
        while ((m = buffer.match(/^([\s\S]*?[.!?…])\s+([\s\S]*)$/))) {
          say(m[1]);
          buffer = m[2];
        }
      }
      streamDone = true;
      say(buffer);
      if (silent) resolve();
      lastSaid.current = full.trim();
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
      // Nothing was heard (no voice, or it never started): show the reply as text.
      if (!audible) setInterviewerText(full);
    },
    [voice, setPhase],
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
      if (e.error === "not-allowed") stop("Microphone access is blocked. You can allow it in your browser's settings for this site, or type your answers below.");
      else if (e.error === "service-not-allowed")
        stop("Speech-to-text is turned off on this device. In Safari it needs Siri or Dictation to be on in your system settings. You can type your answers below.");
      else if (e.error === "audio-capture") stop("We can't find a microphone. Check that one is connected and chosen in your browser, or type your answers below.");
      else if (e.error === "network")
        stop("Speech-to-text can't reach its service, so you'll type your answers below. Check your connection; some browsers, like Brave, don't offer it.");
      else if (e.error === "language-not-supported") stop("Speech-to-text doesn't support this interview language in your browser. You can type your answers below.");
      else if (e.error === "no-speech" && ++silentRounds.current >= 3)
        setHint("Take your time. If you've been speaking, we aren't picking it up: check which microphone your browser uses, or type your answer.");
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
    setPhase(paused.current ? "paused" : "listening");
    if (!paused.current) {
      try {
        ensureRec()?.start();
      } catch {}
    }
  }, [canListen, ensureRec, setPhase]);

  const stopListening = useCallback(() => {
    listening.current = false;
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
    async (text: string, durationMs?: number, timeUp?: boolean): Promise<void> => {
      if (busy.current || ended.current) return;
      busy.current = true;
      stopListening();
      setPhase("thinking");
      setLiveText(text);
      try {
        const res = await fetch(`/api/interviews/${optsRef.current.id}/reply`, {
          method: "POST",
          body: JSON.stringify({ text, clientTurnId: crypto.randomUUID(), durationMs, code: optsRef.current.getCode(), timeUp }),
        });
        await speakStream(res);
      } catch {
        setInterviewerText("Sorry, the connection dropped for a moment. Your answer is saved. Could you say the last part again?");
      }
      busy.current = false;
      const done = await optsRef.current.afterReply();
      if (done) {
        ended.current = true;
        setPhase("ended");
      } else if (pendingTimeUp.current) {
        pendingTimeUp.current = false;
        return send("", undefined, true);
      } else {
        const next = takeQueued();
        if (next) return send(next);
        startListening();
      }
    },
    [speakStream, startListening, stopListening, setPhase, takeQueued],
  );

  const submitNow = useCallback(() => {
    const text = `${finalText.current}${interim.current}`.trim();
    if (!text) return;
    const dur = speechStart.current ? Math.max(0, lastActivity.current - speechStart.current) : undefined;
    void send(text, dur);
  }, [send]);

  // Auto-submit after a patient silence.
  useEffect(() => {
    const t = setInterval(() => {
      if (!listening.current || paused.current || busy.current) return;
      const has = `${finalText.current}${interim.current}`.trim().length > 0;
      if (has && lastActivity.current && Date.now() - lastActivity.current > SILENCE_MS) submitNow();
    }, 250);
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
      micStream.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const engine: Engine = useMemo(
    () => ({
      kind: voice ? "browser" : "text",
      phase,
      interviewerText,
      liveText,
      queuedText,
      levelRef,
      canListen,
      autoTurns: false,
      notice: notice ?? (voice && SRClass === undefined ? noSpeechNotice() : hint),
      async start(options) {
        natural.current = voice && opts.naturalVoice && naturalSupported(opts.language) && naturalState().status === "ready" && options?.natural !== false;
        // Busy until the opening has been spoken: anything typed meanwhile waits for it.
        busy.current = true;
        setPhase("thinking");
        if (canListen) {
          try {
            micStream.current = await navigator.mediaDevices.getUserMedia({ audio: true });
          } catch {
            setNotice("Microphone access is blocked. You can allow it in your browser's settings for this site, or type your answers below.");
          }
        }
        // Warm up the voice list (Chrome loads it lazily).
        window.speechSynthesis?.getVoices();
        const listenOrSend = () => {
          busy.current = false;
          const next = takeQueued();
          if (next) void send(next);
          else startListening();
        };
        if (opts.resuming && lastSaid.current) {
          const text = `Welcome back. ${lastSaid.current}`;
          await speakStream(new Response(text));
          listenOrSend();
          return;
        }
        try {
          const res = await fetch(`/api/interviews/${opts.id}/reply`, { method: "POST", body: JSON.stringify({ text: "" }) });
          await speakStream(res);
        } catch {
          setInterviewerText("We couldn't reach the interviewer. Please check your connection and reload.");
        }
        listenOrSend();
      },
      pause() {
        paused.current = true;
        try {
          recRef.current?.stop();
        } catch {}
        if (phaseRef.current === "listening") setPhase("paused");
      },
      resume() {
        paused.current = false;
        lastActivity.current = Date.now();
        if (phaseRef.current === "paused") {
          setPhase("listening");
          if (canListen && listening.current) {
            try {
              ensureRec()?.start();
            } catch {}
          }
        }
      },
      submitNow,
      sendText(text: string) {
        // While the interviewer has the floor, the answer waits (and shows) until they stop; if they are speaking, stop them now.
        if (busy.current) {
          queue(text);
          if (phaseRef.current === "speaking") cut.current?.();
          return;
        }
        void send(text);
      },
      async repeat() {
        if (!lastSaid.current || busy.current) return;
        busy.current = true;
        const wasListening = listening.current;
        stopListening();
        setLiveText("");
        await speakStream(new Response(lastSaid.current));
        busy.current = false;
        const next = takeQueued();
        if (next) void send(next);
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
        stopNatural();
        window.speechSynthesis?.cancel();
        setPhase("ended");
      },
    }),
    [phase, interviewerText, liveText, queuedText, canListen, notice, hint, SRClass, voice, opts.resuming, opts.id, opts.naturalVoice, opts.language, speakStream, startListening, stopListening, submitNow, send, ensureRec, setPhase, queue, takeQueued],
  );

  return <>{children(engine)}</>;
}
