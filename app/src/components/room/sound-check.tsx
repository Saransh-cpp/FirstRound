"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Logo } from "../logo";
import { Avatar, Button, cx, Spinner } from "../ui";
import { primeAudio, sayLine, stopLine } from "./browser-engine";
import { Ears } from "./cloud-ears";
import { loadNaturalVoice, naturalState, serverNaturalState, subscribeNatural } from "./natural-voice";

/**
 * The sound check: a script that runs before every interview, while the questions are prepared.
 * It goes through the checks from top to bottom by itself. A failed check says what to do in one sentence.
 * Red checks block the interview; amber ones only warn.
 */

type State = "wait" | "run" | "ok" | "warn" | "fail";
interface Row {
  state: State;
  title: string;
  detail?: string;
  fix?: string;
}
type Key = "browser" | "mic" | "room" | "hear" | "understand";

const FRESH: Record<Key, Row> = {
  browser: { state: "wait", title: "Your browser can listen and speak" },
  mic: { state: "wait", title: "Microphone allowed" },
  room: { state: "wait", title: "The room is quiet enough" },
  hear: { state: "wait", title: "We hear you" },
  understand: { state: "wait", title: "We understand you" },
};

// Minimal Web Speech API typings (not in lib.dom).
interface SREvent {
  results: { length: number; [i: number]: { 0: { transcript: string } } };
}
interface SR {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((e: SREvent) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  start(): void;
  abort(): void;
}
type SRCtor = new () => SR;

const speechClass = () => {
  const w = window as unknown as { SpeechRecognition?: SRCtor; webkitSpeechRecognition?: SRCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
};

/** Listen for a few words. Ends shortly after the speaker stops, or at the time limit. */
function listenOnce(SRClass: SRCtor, lang: string, ms: number, onText: (t: string) => void, register: (abort: () => void) => void) {
  return new Promise<{ text: string; error?: string }>((resolve) => {
    const rec = new SRClass();
    rec.lang = lang;
    rec.interimResults = true;
    rec.continuous = true;
    let text = "";
    let done = false;
    let quiet: ReturnType<typeof setTimeout> | undefined;
    const finish = (error?: string) => {
      if (done) return;
      done = true;
      clearTimeout(limit);
      clearTimeout(quiet);
      try {
        rec.abort();
      } catch {}
      resolve({ text: text.trim(), error });
    };
    rec.onresult = (e) => {
      let t = "";
      for (let i = 0; i < e.results.length; i++) t += `${e.results[i][0].transcript} `;
      text = t;
      onText(t.trim());
      clearTimeout(quiet);
      quiet = setTimeout(() => finish(), 1300);
    };
    rec.onerror = (e) => {
      if (e.error !== "no-speech" && e.error !== "aborted") finish(e.error);
    };
    rec.onend = () => {
      if (done) return;
      try {
        rec.start();
      } catch {
        finish();
      }
    };
    const limit = setTimeout(() => finish(), ms);
    register(() => finish("aborted"));
    try {
      rec.start();
    } catch {
      finish("start");
    }
  });
}

/** The same with Google's transcription: the microphone recording, no browser speech recognition. */
function listenCloud(ears: Ears, ms: number, onText: (t: string) => void, register: (abort: () => void) => void) {
  return new Promise<{ text: string; error?: string; detail?: string }>((resolve) => {
    let done = false;
    const finish = (aborted = false) => {
      if (done) return;
      done = true;
      clearInterval(poll);
      clearTimeout(limit);
      if (aborted) {
        ears.cancel();
        return resolve({ text: "", error: "aborted" });
      }
      void ears.finish().then((r) => resolve("text" in r ? { text: r.text } : { text: "", error: "google", detail: r.error }));
    };
    ears.begin();
    const poll = setInterval(() => {
      const h = ears.status();
      if (h.text) onText(h.text);
      if (h.spoke && h.quietMs > 1300) finish();
    }, 100);
    const limit = setTimeout(() => finish(), ms);
    register(() => finish(true));
  });
}

const SPEECH_ERROR: Record<string, string> = {
  network: "Speech recognition can't reach its service. Check your internet connection and open Firstround in Chrome, then press Check again.",
  "service-not-allowed": "Speech recognition is turned off on this device. In Safari, turn on Siri or Dictation in your system settings, or open Firstround in Chrome.",
  "language-not-supported": "This browser can't recognise speech in the interview language. Open Firstround in Chrome.",
  "not-allowed": "Your browser is blocking the microphone. Click the icon to the left of the address, set Microphone to Allow, then press Check again.",
  "audio-capture": "No microphone was found. Plug one in or switch it on, then press Check again.",
  start: "Speech recognition did not start. Reload the page and try again, or open Firstround in Chrome.",
};

export function SoundCheck(p: {
  id: string;
  persona: { displayName: string; headline: string };
  jobTitle: string;
  company: string;
  language: string;
  voiceHint: "female" | "male";
  rate: number;
  /** The natural voice applies (browser speech, English, enabled). */
  wantNatural: boolean;
  /** False with a server-side voice transport, which needs no browser speech recognition. */
  needsSpeech: boolean;
  planReady: boolean;
  minutes: number;
  /** The server has a Google key: check Google's voice and Google's transcription too. */
  googleVoice: boolean;
  resuming: boolean;
  starting: boolean;
  notice?: string;
  onBegin: (natural: boolean) => void;
}) {
  const first = p.persona.displayName.split(" ")[0];
  const [rows, setRows] = useState<Record<Key, Row>>(FRESH);
  const [phase, setPhase] = useState<"idle" | "running" | "done">("idle");
  const [plan, setPlan] = useState<{ state: State; fix?: string }>({ state: p.planReady ? "ok" : "run" });
  const [basicVoice, setBasicVoice] = useState(false);
  const [playFailed, setPlayFailed] = useState(false);
  // Why Google's voice did not answer (a setup problem with the key), if it didn't.
  const [googleProblem, setGoogleProblem] = useState("");
  const basicRef = useRef(false);
  const token = useRef(0);
  const stopRef = useRef<() => void>(() => {});
  const levelRef = useRef(0);
  const nv = useSyncExternalStore(subscribeNatural, naturalState, serverNaturalState);

  const put = useCallback((key: Key, row: Partial<Row>) => setRows((r) => ({ ...r, [key]: { ...r[key], ...row } })), []);

  // Start loading the voice, or settle at once that this device uses the browser's own.
  useEffect(() => {
    if (p.wantNatural) loadNaturalVoice();
  }, [p.wantNatural]);

  // Prepare the questions while the checks run.
  const prepare = useCallback(async () => {
    setPlan({ state: "run" });
    try {
      const res = await fetch(`/api/interviews/${p.id}/plan`, { method: "POST" });
      const d = await res.json();
      if (!res.ok || d.error) throw new Error(d.error);
      setPlan({ state: "ok" });
    } catch {
      setPlan({ state: "fail", fix: "We can't reach the interviewer. Check your internet connection, then press Check again." });
    }
  }, [p.id]);
  const prepared = useRef(false);
  useEffect(() => {
    if (p.planReady || prepared.current) return;
    prepared.current = true;
    void prepare();
  }, [p.planReady, prepare]);

  const run = useCallback(async () => {
    const mine = ++token.current;
    const alive = () => mine === token.current;
    stopRef.current();
    setRows(FRESH);
    setPlayFailed(false);
    setGoogleProblem("");
    setPhase("running");
    const finish = () => {
      stopRef.current();
      if (alive()) setPhase("done");
    };

    // 1. The browser.
    put("browser", { state: "run" });
    const SRClass = speechClass();
    if (!window.isSecureContext || !navigator.mediaDevices) {
      put("browser", { state: "fail", title: "This address can't use the microphone", fix: "Open Firstround on a secure (https) address or on localhost, then press Check again." });
      return finish();
    }
    // With Google's voice and transcription the browser only has to record and play sound.
    if (p.needsSpeech && !p.googleVoice && (!SRClass || !window.speechSynthesis)) {
      put("browser", { state: "fail", title: "This browser can't turn speech into text", fix: "Open Firstround in Chrome, Edge or Safari." });
      return finish();
    }
    put("browser", { state: "ok" });

    // 2. The microphone.
    put("mic", { state: "run" });
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (err) {
      const missing = (err as DOMException)?.name === "NotFoundError";
      put("mic", {
        state: "fail",
        title: missing ? "No microphone found" : "Microphone blocked",
        fix: missing
          ? "Plug in a microphone or switch it on, then press Check again."
          : "Click the icon to the left of the address, set Microphone to Allow, then press Check again.",
      });
      return finish();
    }
    if (!alive()) return stream.getTracks().forEach((t) => t.stop());
    put("mic", { state: "ok", detail: stream.getAudioTracks()[0]?.label || undefined });

    // A level meter on the microphone, for the noise check and "We hear you".
    const ctx = new AudioContext();
    void ctx.resume();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 512;
    ctx.createMediaStreamSource(stream).connect(analyser);
    const data = new Uint8Array(analyser.fftSize);
    let raf = 0;
    let sum = 0;
    let frames = 0;
    let loud = 0;
    const tick = () => {
      analyser.getByteTimeDomainData(data);
      let s = 0;
      for (const v of data) s += ((v - 128) / 128) ** 2;
      const rms = Math.sqrt(s / data.length);
      levelRef.current = Math.min(1, rms * 6);
      sum += rms;
      frames++;
      if (rms > 0.04) loud++;
      raf = requestAnimationFrame(tick);
    };
    tick();
    let abortListen = () => {};
    let ears: Ears | null = null;
    stopRef.current = () => {
      stopRef.current = () => {};
      cancelAnimationFrame(raf);
      levelRef.current = 0;
      abortListen();
      ears?.close();
      stopLine();
      stream.getTracks().forEach((t) => t.stop());
      if (ctx.state !== "closed") void ctx.close().catch(() => {});
    };

    // 3. Background noise, measured before anyone speaks.
    put("room", { state: "run", detail: "Stay quiet for a second…" });
    sum = 0;
    frames = 0;
    await new Promise((r) => setTimeout(r, 1300));
    if (!alive()) return;
    const ambient = frames ? sum / frames : 0;
    put(
      "room",
      ambient > 0.03
        ? { state: "warn", title: "The room is noisy", detail: undefined, fix: "Move somewhere quieter or use a headset. You can continue, but answers may be misheard." }
        : { state: "ok", detail: undefined },
    );

    // 4. Wait for the interviewer's voice (the first download can take a while).
    while (alive() && p.wantNatural && !basicRef.current && ["idle", "loading"].includes(naturalState().status)) {
      await new Promise((r) => setTimeout(r, 300));
    }
    if (!alive()) return;
    // With a Google key: ask for one word first, so a problem with the key is named here and not mid-interview.
    if (p.googleVoice && !basicRef.current) {
      const res = await fetch("/api/voice/speak", { method: "POST", body: JSON.stringify({ text: "Hello.", voiceKey: "check", gender: p.voiceHint, language: p.language, rate: 1 }) }).catch(() => null);
      if (!alive()) return;
      if (!res?.ok) {
        const d = (await res?.json().catch(() => null)) as { error?: string } | null;
        console.warn("voice:", d?.error);
        setGoogleProblem(d?.error || "No answer from the server.");
      }
    }

    // 5 and 6. One round trip: the interviewer speaks, the candidate answers, we show what we heard.
    if (!p.needsSpeech || (!SRClass && !p.googleVoice)) {
      put("hear", { state: "ok" });
      put("understand", { state: "ok" });
      return finish();
    }
    put("hear", { state: "run", detail: `Listen to ${first}…` });
    put("understand", { state: "run" });
    const played = await sayLine(`Hi, I'm ${first}. Can you hear me? Please say: I'm ready.`, {
      language: p.language,
      voiceHint: p.voiceHint,
      voiceKey: p.persona.displayName,
      rate: p.rate,
      natural: p.wantNatural && !basicRef.current,
    });
    if (!alive()) return;
    setPlayFailed(!played);
    put("hear", { state: "run", detail: "Now say: “I'm ready”" });
    loud = 0;
    if (p.googleVoice) {
      try {
        ears = new Ears(stream, p.language);
      } catch {}
    }
    const showHeard = (t: string) => put("understand", { detail: `We heard: “${t}”` });
    const register = (abort: () => void) => (abortListen = abort);
    let heard: { text: string; error?: string; detail?: string };
    if (ears) heard = await listenCloud(ears, 9000, showHeard, register);
    else if (SRClass) heard = await listenOnce(SRClass, p.language, 9000, showHeard, register);
    else heard = { text: "", error: "recorder" };
    if (!alive()) return;
    // Google didn't answer. Where the browser can recognise speech itself, the interview falls back on it.
    if (heard.error === "google" || heard.error === "recorder") {
      // The provider's own words stay in the console: the screen names no provider.
      if (heard.error === "google") console.warn("transcription:", heard.detail);
      const why = heard.error === "google" ? "The transcription didn't answer." : "This browser can't record the microphone.";
      put("hear", loud >= 8 ? { state: "ok", detail: undefined } : { state: "wait", detail: undefined });
      put(
        "understand",
        SRClass && heard.error === "google"
          ? { state: "warn", detail: undefined, fix: `${why} Press Check again. If it keeps failing, the interview uses your browser's own recognition instead.` }
          : { state: "fail", title: "We can't turn your speech into text", detail: undefined, fix: `${why} Press Check again, or open Firstround in Chrome.` },
      );
      return finish();
    }
    const sound = loud >= 8;
    if (heard.error && SPEECH_ERROR[heard.error]) {
      put("hear", sound ? { state: "ok", detail: undefined } : { state: "wait", detail: undefined });
      put("understand", { state: "fail", title: "Speech recognition isn't working", detail: undefined, fix: SPEECH_ERROR[heard.error] });
    } else if (heard.text) {
      put("hear", { state: "ok", detail: undefined });
      put(
        "understand",
        /ready/i.test(heard.text)
          ? { state: "ok", detail: `We heard: “${heard.text}”` }
          : { state: "warn", detail: `We heard: “${heard.text}”`, fix: "If that isn't what you said, speak a little slower and closer to the microphone." },
      );
    } else if (sound) {
      put("hear", { state: "ok", detail: undefined });
      put("understand", { state: "fail", title: "We couldn't make out words", detail: undefined, fix: "Speak a little slower and closer to the microphone, then press Check again." });
    } else {
      put("hear", { state: "fail", title: "No sound is coming in", detail: undefined, fix: "Unmute your microphone or choose another one in your computer's sound settings, then press Check again." });
      put("understand", { state: "wait", detail: undefined });
    }
    finish();
  }, [p.needsSpeech, p.wantNatural, p.googleVoice, p.language, p.voiceHint, p.persona.displayName, p.rate, first, put]);

  // Runs by itself when the browser already allows sound (the candidate just pressed Start); otherwise one tap starts it.
  const [needsTap, setNeedsTap] = useState(false);
  useEffect(() => {
    const active = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation?.hasBeenActive;
    const t = setTimeout(() => (active ? void run() : setNeedsTap(true)), 0);
    return () => {
      clearTimeout(t);
      // A counter, not a DOM node: bumping it cancels a check that is still running.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      token.current++;
      stopRef.current();
    };
  }, [run]);

  // The voice row follows the download.
  const voiceRow: Row = googleProblem
    ? {
        state: "warn",
        title: `${first}'s voice isn't answering`,
        fix: "The interview uses your browser's voice instead. Press Check again to try once more.",
      }
    : playFailed
    ? { state: "warn", title: `We couldn't play ${first}'s voice`, fix: "Turn the volume up and check which speakers or headphones your computer uses, then press Check again." }
    : !p.wantNatural || basicVoice || nv.status === "unsupported" || nv.status === "error"
      ? { state: "ok", title: `${first}'s voice is ready`, detail: p.wantNatural ? "Using your browser's voice." : undefined }
      : nv.status === "ready"
        ? { state: "ok", title: `${first}'s voice is ready` }
        : { state: "run", title: `Loading ${first}'s voice`, detail: `First time only · ${Math.round(nv.progress * 100)}%` };
  const planRow: Row = { state: plan.state, title: plan.state === "fail" ? "The questions couldn't be prepared" : "Your questions are ready", fix: plan.fix };

  const list: { key: string; row: Row; meter?: boolean; action?: React.ReactNode }[] = [
    { key: "browser", row: rows.browser },
    { key: "mic", row: rows.mic },
    { key: "room", row: rows.room },
    {
      key: "voice",
      row: voiceRow,
      action:
        voiceRow.state === "run" ? (
          <button
            type="button"
            className="mt-1 text-[13px] font-medium text-accent hover:text-accent-strong"
            onClick={() => {
              basicRef.current = true;
              setBasicVoice(true);
            }}
          >
            Use the standard voice instead
          </button>
        ) : undefined,
    },
    { key: "hear", row: rows.hear, meter: rows.hear.state === "run" },
    { key: "understand", row: rows.understand },
    { key: "plan", row: planRow },
  ];
  const states = list.map((x) => x.row.state);
  const problems = states.filter((s) => s === "fail").length;
  const warnings = states.filter((s) => s === "warn").length;
  const allDone = phase === "done" && states.every((s) => s === "ok" || s === "warn");
  const again = () => {
    if (plan.state === "fail") void prepare();
    primeAudio();
    void run();
  };

  return (
    <div className="wash flex min-h-screen flex-col">
      <header className="mx-auto flex w-full max-w-5xl items-center gap-4 px-6 py-6">
        <Logo />
        <span className="ml-auto truncate text-sm text-muted">
          {p.jobTitle} · {p.company}
        </span>
      </header>
      <main className="mx-auto w-full max-w-xl flex-1 px-6 pb-16 pt-4">
        <div className="animate-fade-in rounded-[28px] border border-line bg-card p-6 shadow-lift sm:p-8">
          <div className="flex items-center gap-3">
            <Avatar name={p.persona.displayName} size={44} />
            <div className="min-w-0">
              <div className="truncate font-medium">{p.persona.displayName}</div>
              <div className="truncate text-sm text-muted">{p.persona.headline} · AI interviewer</div>
            </div>
          </div>
          <h1 className="mt-6 text-[28px] font-semibold leading-tight">Sound check</h1>
          <p className="mt-1 text-ink-soft">
            {phase === "idle"
              ? "A few seconds to make sure you and your interviewer can hear each other."
              : problems
                ? `${problems === 1 ? "One thing" : `${problems} things`} to fix before you start.`
                : allDone
                  ? warnings
                    ? "You can start. One thing could be better."
                    : "Everything works. Take a breath, then begin."
                  : "This takes a few seconds while your questions are prepared."}
          </p>

          <ul className="mt-5 overflow-hidden rounded-2xl border border-line">
            {list.map(({ key, row, meter, action }) => (
              <li key={key} className="grid grid-cols-[24px_1fr_auto] items-start gap-3 border-t border-line px-4 py-3 first:border-t-0">
                <StateIcon state={row.state} />
                <div className="min-w-0">
                  <div className={cx("text-[15px]", row.state === "wait" && "text-muted")}>{row.title}</div>
                  {(row.detail || meter) && (
                    <div className="mt-0.5 flex items-center gap-2 text-[13px] text-muted">
                      {meter && <Meter levelRef={levelRef} />}
                      {row.detail}
                    </div>
                  )}
                  {action}
                  {row.fix && (
                    <p
                      className={cx(
                        "mt-2 rounded-r-lg border-l-[3px] px-3 py-2 text-[13.5px] leading-snug",
                        row.state === "warn" ? "border-l1 bg-l1-soft text-l1-ink" : "border-bad bg-bad-soft text-bad-ink",
                      )}
                    >
                      <span className="font-semibold">What to do: </span>
                      {row.fix}
                    </p>
                  )}
                </div>
                <span
                  className={cx(
                    "pt-0.5 font-mono text-[12px] font-medium",
                    row.state === "ok" && "text-l3-ink",
                    row.state === "warn" && "text-l1-ink",
                    row.state === "fail" && "text-bad-ink",
                    row.state === "run" && "text-accent",
                    row.state === "wait" && "text-muted",
                  )}
                >
                  {{ ok: "OK", warn: "Warning", fail: "Fix", run: "Checking", wait: "Waiting" }[row.state]}
                </span>
              </li>
            ))}
          </ul>

          {p.notice && <p className="mt-4 rounded-2xl bg-l1-soft px-4 py-2.5 text-sm text-l1-ink">{p.notice}</p>}

          <div className="mt-6 flex flex-wrap items-center gap-3">
            {phase === "idle" ? (
              needsTap && (
                <Button
                  onClick={() => {
                    primeAudio();
                    setNeedsTap(false);
                    void run();
                  }}
                >
                  Run the sound check
                </Button>
              )
            ) : (
              <>
                <Button onClick={() => p.onBegin(p.wantNatural && !basicVoice && nv.status === "ready")} disabled={!allDone || p.starting}>
                  {p.starting ? (
                    <>
                      <Spinner /> Starting…
                    </>
                  ) : (
                    <>
                      {p.resuming ? "Continue the interview" : "Begin the interview"} <span aria-hidden>→</span>
                    </>
                  )}
                </Button>
                {phase === "done" && (problems > 0 || warnings > 0) && (
                  <Button variant="secondary" onClick={again}>
                    Check again
                  </Button>
                )}
              </>
            )}
          </div>
          {allDone && (
            <p className="mt-4 text-[13px] text-muted">
              Didn&apos;t hear {first}? Turn the volume up, then{" "}
              <button type="button" className="font-medium text-accent hover:text-accent-strong" onClick={again}>
                check again
              </button>
              .
            </p>
          )}
        </div>
        <p className="mt-5 text-center text-[13px] text-muted">
          About {p.minutes} minutes. {first} speaks, you answer out loud, like on a call.
        </p>
      </main>
    </div>
  );
}

function StateIcon({ state }: { state: State }) {
  if (state === "run") return <Spinner className="mt-0.5 h-5 w-5 text-accent" />;
  if (state === "wait") return <span aria-hidden className="mt-0.5 h-5 w-5 rounded-full border-2 border-line-strong" />;
  return (
    <span
      aria-hidden
      className={cx(
        "mt-0.5 flex h-5 w-5 items-center justify-center rounded-full text-[12px] font-bold text-white",
        state === "ok" && "bg-l3",
        state === "warn" && "bg-l1",
        state === "fail" && "bg-bad",
      )}
    >
      {state === "ok" ? "✓" : "!"}
    </span>
  );
}

/** Five bars that follow the microphone. */
export function Meter({ levelRef, tone = "bg-l3" }: { levelRef: { current: number }; tone?: string }) {
  const el = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let raf = 0;
    let smooth = 0;
    const shape = [0.45, 0.8, 1, 0.7, 0.4];
    const tick = () => {
      smooth += (levelRef.current - smooth) * 0.3;
      el.current?.childNodes.forEach((n, i) => {
        (n as HTMLElement).style.height = `${Math.max(3, Math.min(16, smooth * 22 * shape[i] + 3))}px`;
      });
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [levelRef]);
  return (
    <span ref={el} aria-hidden className="inline-flex h-4 items-end gap-[3px]">
      {[0, 1, 2, 3, 4].map((i) => (
        <span key={i} className={cx("w-[3px] rounded-full", tone)} style={{ height: 3 }} />
      ))}
    </span>
  );
}
