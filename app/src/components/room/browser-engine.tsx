"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import type { Engine, EngineOptions, Phase } from "./engine";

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

/** Wait this long after the last word before treating the answer as finished. Patient on purpose. */
const SILENCE_MS = 2400;

const FEMALE = ["Samantha", "Karen", "Moira", "Tessa", "Serena", "Fiona", "Victoria", "Google UK English Female", "Microsoft Aria", "Microsoft Jenny", "Microsoft Sonia", "Amélie", "Anna"];
const MALE = ["Daniel", "Alex", "Arthur", "Oliver", "Aaron", "Rishi", "Google UK English Male", "Microsoft Guy", "Microsoft Ryan", "Thomas", "Markus"];

function pickVoice(lang: string, hint: "female" | "male") {
  const voices = window.speechSynthesis?.getVoices() ?? [];
  const base = lang.slice(0, 2);
  const inLang = voices.filter((v) => v.lang.toLowerCase().startsWith(base));
  const prefs = hint === "female" ? FEMALE : MALE;
  for (const name of prefs) {
    const v = inLang.find((x) => x.name.includes(name));
    if (v) return v;
  }
  return inLang.find((v) => v.lang === lang) ?? inLang[0] ?? null;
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
  const micStream = useRef<MediaStream | null>(null);
  const optsRef = useRef(opts);
  useEffect(() => {
    optsRef.current = opts;
  }, [opts]);

  // Read browser-only support without a server/client hydration mismatch.
  const SRClass = useSyncExternalStore(
    noopSubscribe,
    () => {
      const w = window as unknown as { SpeechRecognition?: SRCtor; webkitSpeechRecognition?: SRCtor };
      return w.SpeechRecognition ?? w.webkitSpeechRecognition;
    },
    () => undefined,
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
    const tick = (t: number) => {
      if (phaseRef.current === "speaking") {
        levelRef.current = 0.35 + 0.25 * Math.sin(t / 180) * Math.sin(t / 470);
      } else if (phaseRef.current === "listening" && micStream.current) {
        if (!analyser) {
          const ctx = new AudioContext();
          analyser = ctx.createAnalyser();
          analyser.fftSize = 512;
          ctx.createMediaStreamSource(micStream.current).connect(analyser);
          data = new Uint8Array(new ArrayBuffer(analyser.fftSize));
        }
        analyser.getByteTimeDomainData(data!);
        let sum = 0;
        for (const v of data!) sum += ((v - 128) / 128) ** 2;
        levelRef.current = Math.min(1, Math.sqrt(sum / data!.length) * 5);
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
      const voiceObj = voice ? pickVoice(optsRef.current.language, optsRef.current.voiceHint) : null;
      const say = (s: string) => {
        if (!voice || !s.trim() || !window.speechSynthesis) return;
        pending++;
        const u = new SpeechSynthesisUtterance(s.trim());
        if (voiceObj) u.voice = voiceObj;
        u.lang = optsRef.current.language;
        u.rate = optsRef.current.rate;
        u.onend = u.onerror = () => {
          pending--;
          if (streamDone && pending <= 0) resolve();
        };
        window.speechSynthesis.speak(u);
      };
      setPhase(voice ? "speaking" : "thinking");
      for (;;) {
        const { value, done: d } = await reader.read();
        if (d) break;
        const chunk = dec.decode(value, { stream: true });
        full += chunk;
        buffer += chunk;
        setInterviewerText(full);
        // Speak each complete sentence as soon as it arrives.
        let m: RegExpMatchArray | null;
        while ((m = buffer.match(/^([\s\S]*?[.!?…])\s+([\s\S]*)$/))) {
          say(m[1]);
          buffer = m[2];
        }
      }
      streamDone = true;
      say(buffer);
      lastSaid.current = full.trim();
      // The reply is saved once the stream ends: refresh the transcript while it is still being spoken.
      void optsRef.current.afterReply();
      if (pending <= 0) resolve();
      // Safety net: some browsers never fire `end` for synthesized speech.
      const words = full.split(/\s+/).length;
      const watchdog = new Promise<void>((r) => setTimeout(r, Math.max(2500, (words * 420) / optsRef.current.rate + 1500)));
      await Promise.race([done, watchdog]);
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
      if (e.error === "not-allowed" || e.error === "service-not-allowed") {
        listening.current = false;
        setNotice("Microphone access is blocked. You can type your answers below.");
      }
    };
    recRef.current = rec;
    return rec;
  }, [SRClass]);

  const startListening = useCallback(() => {
    if (ended.current) return;
    finalText.current = "";
    interim.current = "";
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
      } else startListening();
    },
    [speakStream, startListening, stopListening, setPhase],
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

  useEffect(
    () => () => {
      ended.current = true;
      listening.current = false;
      try {
        recRef.current?.abort();
      } catch {}
      window.speechSynthesis?.cancel();
      micStream.current?.getTracks().forEach((t) => t.stop());
    },
    [],
  );

  const engine: Engine = useMemo(
    () => ({
      kind: voice ? "browser" : "text",
      phase,
      interviewerText,
      liveText,
      levelRef,
      canListen,
      autoTurns: false,
      notice: notice ?? (voice && !SRClass ? "Speech recognition isn't available in this browser. The interviewer will speak; you can type your answers." : undefined),
      async start() {
        setPhase("thinking");
        if (canListen) {
          try {
            micStream.current = await navigator.mediaDevices.getUserMedia({ audio: true });
          } catch {
            setNotice("Microphone access is blocked. You can type your answers below.");
          }
        }
        // Warm up the voice list (Chrome loads it lazily).
        window.speechSynthesis?.getVoices();
        if (opts.resuming && lastSaid.current) {
          const text = `Welcome back. ${lastSaid.current}`;
          await speakStream(new Response(text));
          startListening();
          return;
        }
        try {
          const res = await fetch(`/api/interviews/${opts.id}/reply`, { method: "POST", body: JSON.stringify({ text: "" }) });
          await speakStream(res);
        } catch {
          setInterviewerText("We couldn't reach the interviewer. Please check your connection and reload.");
        }
        startListening();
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
        void send(text);
      },
      async repeat() {
        if (!lastSaid.current || busy.current) return;
        const wasListening = listening.current;
        stopListening();
        await speakStream(new Response(lastSaid.current));
        if (wasListening || phaseRef.current === "speaking") startListening();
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
        window.speechSynthesis?.cancel();
        setPhase("ended");
      },
    }),
    [phase, interviewerText, liveText, canListen, notice, SRClass, voice, opts.resuming, opts.id, speakStream, startListening, stopListening, submitNow, send, ensureRec, setPhase],
  );

  return <>{children(engine)}</>;
}
