"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type MutableRefObject, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Logo } from "../logo";
import { Avatar, Button, cx, Level } from "../ui";
import { BrowserEngine, primeAudio } from "./browser-engine";
import { LiveKitEngine } from "./livekit-engine";
import { loadNaturalVoice, naturalLanguage, naturalState, serverNaturalState, subscribeNatural } from "./natural-voice";
import type { Engine, EngineOptions } from "./engine";
import * as I from "./icons";

interface RoomProps {
  id: string;
  persona: { displayName: string; role: string; headline: string; kind: string; voiceHint: "female" | "male" };
  candidateName: string;
  jobTitle: string;
  company: string;
  /** The round of the hiring process being simulated, e.g. "System design". */
  roundLabel?: string;
  modelName: string;
  stages: { id: string; label: string }[];
  initialStageIndex: number;
  initialTurns: { id: string; speaker: "interviewer" | "candidate"; text: string }[];
  medium: "voice" | "text";
  mode: "exam" | "coach";
  settings: { captions: boolean; showTimer: boolean; assessorLens: boolean; speakingRate: number; naturalVoice: boolean };
  language: string;
  workspace: "code" | "notes" | "exhibit" | "none";
  livekitConfigured: boolean;
  timed: boolean;
  durationMin: number;
  deadlineAt: string | null;
}

interface Live {
  stageIndex: number;
  wrappedUp: boolean;
  coverage: { id: string; label: string; mustCover: boolean; level: number }[];
  coachNote: string;
  turns: { id: string; speaker: "interviewer" | "candidate"; text: string }[];
}

type Panel = "none" | "chat" | "notes" | "assessor";

export function Room(props: RoomProps) {
  const router = useRouter();
  const [live, setLive] = useState<Live>({
    stageIndex: props.initialStageIndex,
    wrappedUp: false,
    coverage: [],
    coachNote: "",
    turns: props.initialTurns,
  });
  const [conn, setConn] = useState<{ url: string; token: string } | null | "none">(props.livekitConfigured && props.medium === "voice" ? null : "none");
  const [lkStarted, setLkStarted] = useState(false);
  const [notes, setNotes] = useState("");
  const [shareNotes, setShareNotes] = useState(props.workspace === "code");
  const [panel, setPanel] = useState<Panel>(props.medium === "text" ? "chat" : "none");
  const sharedRef = useRef("");
  const notesRef = useRef({ notes, shareNotes });
  useEffect(() => {
    notesRef.current = { notes, shareNotes };
  }, [notes, shareNotes]);

  const refresh = useCallback(async () => {
    const res = await fetch(`/api/interviews/${props.id}/state`, { cache: "no-store" });
    if (!res.ok) return false;
    const s = await res.json();
    setLive({ stageIndex: s.stageIndex, wrappedUp: s.wrappedUp, coverage: s.coverage, coachNote: s.coachNote, turns: s.turns });
    return !!s.wrappedUp;
  }, [props.id]);

  useEffect(() => {
    const first = setTimeout(refresh, 0);
    const t = setInterval(refresh, 4000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [refresh]);

  // LiveKit token (only when configured); otherwise browser speech.
  useEffect(() => {
    if (conn !== null) return;
    fetch(`/api/livekit/token?interview=${props.id}`)
      .then((r) => r.json())
      .then((d) => setConn(d.configured ? { url: d.url, token: d.token } : "none"))
      .catch(() => setConn("none"));
  }, [conn, props.id]);

  const lastInterviewer = [...props.initialTurns].reverse().find((t) => t.speaker === "interviewer")?.text ?? "";
  const lastQuestion = [...props.initialTurns].reverse().find((t) => t.speaker === "interviewer" && t.text.includes("?"))?.text ?? "";
  const opts: EngineOptions = {
    id: props.id,
    language: props.language,
    voiceHint: props.persona.voiceHint,
    voiceKey: props.persona.displayName,
    naturalVoice: props.settings.naturalVoice,
    rate: props.settings.speakingRate,
    resuming: props.initialTurns.length > 0,
    timed: props.timed,
    lastInterviewerText: lastInterviewer,
    lastQuestionText: lastQuestion,
    getCode: () => {
      const { notes: n, shareNotes: s } = notesRef.current;
      if (!s || !n.trim() || n === sharedRef.current) return undefined;
      sharedRef.current = n;
      return n;
    },
    afterReply: refresh,
  };

  const ui = (engine: Engine) => (
    <RoomUI
      {...props}
      engine={engine}
      live={live}
      notes={notes}
      setNotes={setNotes}
      shareNotes={shareNotes}
      setShareNotes={setShareNotes}
      panel={panel}
      setPanel={setPanel}
      onEnded={() => router.push(`/interviews/${props.id}/report`)}
    />
  );

  if (conn === null) {
    return <div className="flex flex-1 items-center justify-center text-ink-soft">Connecting…</div>;
  }
  if (conn !== "none" && props.medium === "voice") {
    return (
      <LiveKitEngine opts={opts} conn={conn} started={lkStarted} onStart={() => setLkStarted(true)}>
        {ui}
      </LiveKitEngine>
    );
  }
  return (
    <BrowserEngine opts={opts} voice={props.medium === "voice"}>
      {ui}
    </BrowserEngine>
  );
}

// ---------- Small building blocks ----------

/** The candidate's own camera. Local only: never recorded or sent. */
function SelfVideo({ stream }: { stream: MediaStream }) {
  const ref = useCallback(
    (el: HTMLVideoElement | null) => {
      if (el && el.srcObject !== stream) el.srcObject = stream;
    },
    [stream],
  );
  return <video ref={ref} autoPlay playsInline muted className="h-full w-full -scale-x-100 object-cover" />;
}

/** Initials with a soft ring that follows the voice, like a call tile with the camera off. */
function SpeakingAvatar({ name, size, active, levelRef, color }: { name: string; size: number; active: boolean; levelRef: MutableRefObject<number>; color: string }) {
  const ring = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let raf = 0;
    let smooth = 0;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const tick = () => {
      const target = active ? Math.max(0.15, levelRef.current) : 0;
      smooth += (target - smooth) * 0.18;
      if (ring.current) {
        const spread = reduce ? (active ? 4 : 0) : 3 + smooth * 12;
        ring.current.style.boxShadow = active ? `0 0 0 ${spread}px ${color}` : "0 0 0 0 transparent";
      }
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [active, levelRef, color]);
  return (
    <div ref={ring} className="rounded-full" style={{ width: size, height: size }}>
      <Avatar name={name} size={size} />
    </div>
  );
}

function CallButton({
  label,
  onClick,
  off,
  disabled,
  children,
  tone = "default",
}: {
  label: string;
  onClick: () => void;
  off?: boolean;
  disabled?: boolean;
  children: ReactNode;
  tone?: "default" | "leave" | "panel";
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      aria-pressed={tone === "panel" ? !off : undefined}
      className={cx(
        "flex h-12 items-center justify-center rounded-full transition-colors disabled:opacity-40",
        tone === "leave" ? "w-16 bg-[#b5493b] text-white hover:bg-[#9e3f33]" : "w-12",
        tone === "default" && (off ? "bg-[#a55a3c] text-white hover:bg-[#8c4a2f]" : "bg-[#3b3834] text-[#ece9e4] hover:bg-[#4a4642]"),
        tone === "panel" && (off ? "text-[#ece9e4]/80 hover:bg-[#3b3834]" : "bg-[#ece9e4] text-[#1c1b19]"),
      )}
    >
      {children}
    </button>
  );
}

function fmtClock(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

// ---------- The call ----------

function RoomUI(
  p: RoomProps & {
    engine: Engine;
    live: Live;
    notes: string;
    setNotes: (s: string) => void;
    shareNotes: boolean;
    setShareNotes: (b: boolean) => void;
    panel: Panel;
    setPanel: (p: Panel) => void;
    onEnded: () => void;
  },
) {
  const { engine, live } = p;
  const [draft, setDraft] = useState("");
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [ending, setEnding] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [deadline, setDeadline] = useState<string | null>(p.deadlineAt);
  const [now, setNow] = useState(() => Date.now());
  const [confirmStart, setConfirmStart] = useState(false);
  const [starting, setStarting] = useState(false);
  const [paywall, setPaywall] = useState(false);
  const [micOff, setMicOff] = useState(false);
  const [captions, setCaptions] = useState(p.settings.captions);
  const [cam, setCam] = useState<MediaStream | null>(null);
  const [camError, setCamError] = useState("");
  const camRef = useRef<MediaStream | null>(null);
  const timeUpSent = useRef(false);
  const endedOnce = useRef(false);
  const transcriptEnd = useRef<HTMLDivElement>(null);
  const first = p.persona.displayName.split(" ")[0];
  const you = p.candidateName || "You";
  const text = p.medium === "text";
  // The natural voice downloads once per browser; the invitation page usually starts it.
  const nv = useSyncExternalStore(subscribeNatural, naturalState, serverNaturalState);
  const wantNatural = !text && p.settings.naturalVoice && engine.kind === "browser" && naturalLanguage(p.language);
  const [basicVoice, setBasicVoice] = useState(false);
  // Starts the download, or settles at once that this device will use the browser's voice (no WebGPU, Safari).
  useEffect(() => {
    if (wantNatural) loadNaturalVoice();
  }, [wantNatural]);
  // "idle" too: until the voice has started loading, joining would fall back to the browser's voice for the whole call.
  const voiceLoading = wantNatural && (nv.status === "idle" || nv.status === "loading") && !basicVoice;

  const finish = useCallback(async () => {
    if (endedOnce.current) return;
    endedOnce.current = true;
    setEnding(true);
    engine.stop();
    camRef.current?.getTracks().forEach((t) => t.stop());
    await fetch(`/api/interviews/${p.id}/end`, { method: "POST" });
    setTimeout(p.onEnded, 1600);
  }, [engine, p]);

  useEffect(() => {
    if (engine.phase === "ended" && !endedOnce.current) void finish();
  }, [engine.phase, finish]);

  useEffect(() => () => camRef.current?.getTracks().forEach((t) => t.stop()), []);

  async function toggleCam() {
    if (camRef.current) {
      camRef.current.getTracks().forEach((t) => t.stop());
      camRef.current = null;
      setCam(null);
      return;
    }
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { width: 1280, height: 720 } });
      camRef.current = s;
      setCam(s);
      setCamError("");
    } catch {
      setCamError(
        window.isSecureContext
          ? "We can't access your camera. You can allow it in your browser's settings for this site, or continue with it off."
          : "Your browser only allows the camera on a secure (https) connection. You can continue with it off.",
      );
    }
  }

  function toggleMic() {
    if (micOff) {
      setMicOff(false);
      if (engine.phase !== "intro") engine.resume();
    } else {
      setMicOff(true);
      if (engine.phase !== "intro") engine.pause();
    }
  }

  // Timed interviews: tick the clock, let the interviewer close at zero, end shortly after.
  useEffect(() => {
    if (!p.timed || !deadline) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [p.timed, deadline]);
  const remaining = p.timed && deadline ? Math.max(0, new Date(deadline).getTime() - now) : null;
  useEffect(() => {
    if (remaining === null || remaining > 0 || engine.phase === "intro" || endedOnce.current) return;
    if (!timeUpSent.current) {
      timeUpSent.current = true;
      engine.timeUp();
    }
    if (deadline && now - new Date(deadline).getTime() > 45000) void finish();
  }, [remaining, engine, deadline, now, finish]);

  useEffect(() => {
    if (p.timed || engine.phase === "intro") return;
    const t = setInterval(() => setElapsed((e) => e + 1), 1000);
    return () => clearInterval(t);
  }, [p.timed, engine.phase]);

  // Keep the latest message in view, including an answer just sent or queued.
  useEffect(() => {
    transcriptEnd.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [live.turns.length, engine.interviewerText, engine.liveText, engine.queuedText, engine.phase, p.panel]);

  async function begin(natural = !basicVoice) {
    // Must run inside the click, before any await, or Safari stays silent.
    primeAudio();
    setStarting(true);
    const res = await fetch(`/api/interviews/${p.id}/start`, { method: "POST" });
    setStarting(false);
    if (res.status === 402) {
      setConfirmStart(false);
      setPaywall(true);
      return;
    }
    const d = await res.json();
    setDeadline(d.deadlineAt ?? null);
    setConfirmStart(false);
    engine.start({ natural });
    if (micOff) engine.pause();
  }

  // You can always type. Sending while the interviewer speaks interrupts them; while a reply is being prepared, wait.
  const canSend = engine.phase !== "thinking";
  const submitDraft = async () => {
    const t = draft.trim();
    if (!t || !canSend) return;
    setDraft("");
    // Didn't reach the server: put it back so nothing typed is lost.
    if ((await engine.sendText(t)) === false) setDraft((d) => d || t);
  };

  const togglePanel = (x: Panel) => p.setPanel(p.panel === x ? "none" : x);

  // ----- Pre-join screen -----
  if (engine.phase === "intro") {
    const expired = remaining === 0;
    // Back after a reload or a dropped connection: the interview has already started.
    const rejoining = !!deadline || p.initialTurns.length > 0;
    return (
      <div className="flex min-h-screen flex-col bg-paper">
        <header className="flex items-center gap-4 px-6 py-4">
          <Logo href="/home" />
          <span className="ml-auto truncate text-sm text-muted">
            {p.roundLabel ? `${p.roundLabel} · ` : ""}
            {p.jobTitle} · {p.company}
          </span>
        </header>
        <main className="flex flex-1 items-center justify-center px-6 py-8">
          <div className="grid w-full max-w-5xl items-center gap-10 md:grid-cols-[1.35fr_1fr]">
            <div>
              <div className="relative aspect-video overflow-hidden rounded-2xl bg-[#2a2825]">
                {cam ? (
                  <SelfVideo stream={cam} />
                ) : (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-[#ece9e4]/70">
                    <Avatar name={you} size={96} />
                    <span className="text-sm">Camera is off</span>
                  </div>
                )}
                <span className="absolute left-4 top-4 rounded-md bg-black/40 px-2 py-0.5 text-sm text-white">{you}</span>
                {!text && (
                  <div className="absolute bottom-4 left-1/2 flex -translate-x-1/2 gap-3">
                    <CallButton label={micOff ? "Turn on microphone" : "Turn off microphone"} onClick={toggleMic} off={micOff}>
                      {micOff ? <I.MicOff /> : <I.Mic />}
                    </CallButton>
                    <CallButton label={cam ? "Turn off camera" : "Turn on camera"} onClick={toggleCam} off={!cam}>
                      {cam ? <I.Cam /> : <I.CamOff />}
                    </CallButton>
                  </div>
                )}
              </div>
              <p className="mt-3 text-sm text-muted">
                {camError || "Your camera is only shown to you. Nothing is recorded or sent."}
              </p>
            </div>

            <div>
              <h1 className="font-serif text-[30px]">Ready to join?</h1>
              <div className="mt-5 flex items-center gap-3">
                <Avatar name={p.persona.displayName} size={48} verified={p.persona.kind === "verified"} />
                <div>
                  <div className="font-medium">{p.persona.displayName}</div>
                  <div className="text-sm text-ink-soft">{p.persona.headline}</div>
                  <div className="text-xs text-muted">{p.persona.kind === "verified" ? "AI twin" : "AI interviewer"} · camera off</div>
                </div>
              </div>
              {voiceLoading && (
                <p className="mt-3 text-sm text-muted">Getting {first}&apos;s voice ready. The first time can take a minute or two; after that it&apos;s quicker.</p>
              )}
              {wantNatural && !basicVoice && nv.status === "error" && (
                <p className="mt-3 text-sm text-muted">
                  {first}&apos;s natural voice couldn&apos;t be loaded, so {first} will use your browser&apos;s voice. Reload the page to try again.
                </p>
              )}

              {expired ? (
                <>
                  <p className="mt-6 text-ink-soft">The time for this interview has run out. Your answers are saved.</p>
                  <Button className="mt-6" onClick={() => void finish()}>Get feedback</Button>
                </>
              ) : (
                <>
                  {p.timed && rejoining ? (
                    <div className="mt-6 rounded-2xl border border-line bg-card p-5">
                      <div className="font-medium">Timed interview · {Math.ceil((remaining ?? 0) / 60000)} minutes left</div>
                      <p className="mt-2 text-[15px] text-ink-soft">The clock is running. Rejoin to carry on where you left off.</p>
                    </div>
                  ) : p.timed ? (
                    <div className="mt-6 rounded-2xl border border-line bg-card p-5">
                      <div className="font-medium">Timed interview · {p.durationMin} minutes</div>
                      <ul className="mt-2 space-y-1.5 text-[15px] text-ink-soft">
                        <li>The clock starts when you join and can&apos;t be paused.</li>
                        <li>One interview is used from your plan at that moment, not before.</li>
                        <li>Have a quiet place, a working microphone and {p.durationMin} free minutes.</li>
                      </ul>
                    </div>
                  ) : (
                    <p className="mt-6 text-[15px] text-ink-soft">
                      {rejoining ? `${first} will pick up where you left off.` : `${first} will introduce the format first.`} This interview is untimed: turn your microphone off whenever you need a moment, and {first} will wait.
                    </p>
                  )}
                  {paywall && (
                    <div className="mt-4 rounded-xl bg-paper-deep px-4 py-3 text-sm text-ink-soft">
                      Your free week has ended. To keep practising, <a href="/pricing" className="text-accent hover:underline">buy interviews or subscribe</a>, or{" "}
                      <a href="/contribute" className="text-accent hover:underline">share a real interview</a> to get one more. Nothing was used.
                    </div>
                  )}
                  {engine.notice && <div className="mt-4 rounded-xl bg-sand-soft px-4 py-3 text-sm text-sand">{engine.notice}</div>}
                  <div className="mt-6 flex flex-wrap gap-3">
                    <Button onClick={() => (p.timed && !rejoining ? setConfirmStart(true) : void begin())} disabled={starting || voiceLoading}>
                      {starting
                        ? "Joining…"
                        : voiceLoading
                          ? `Preparing ${first}'s voice · ${Math.round(nv.progress * 100)}%`
                          : rejoining
                            ? "Rejoin"
                            : p.timed
                              ? "Join and start the clock"
                              : "Join now"}
                    </Button>
                    {voiceLoading && (
                      <button
                        type="button"
                        className="px-1 text-sm text-ink-soft hover:text-ink"
                        onClick={() => {
                          setBasicVoice(true);
                          if (p.timed && !rejoining) setConfirmStart(true);
                          else void begin(false);
                        }}
                      >
                        Join now with your browser&apos;s voice
                      </button>
                    )}
                    <a href={`/invites/${p.id}`} className="inline-flex items-center px-3 text-[15px] text-ink-soft hover:text-ink">Back</a>
                  </div>
                </>
              )}
            </div>
          </div>
        </main>

        {confirmStart && (
          <div className="fixed inset-0 z-20 flex items-center justify-center bg-ink/20 px-6">
            <div className="w-full max-w-sm rounded-2xl bg-card p-6 shadow-xl">
              <div className="font-serif text-xl">Start the clock?</div>
              <p className="mt-2 text-[15px] text-ink-soft">
                Your {p.durationMin} minutes start as soon as you confirm, and the interview can&apos;t be paused. One interview is used from your plan.
              </p>
              <div className="mt-6 flex justify-end gap-2">
                <Button variant="ghost" onClick={() => setConfirmStart(false)}>Not yet</Button>
                <Button onClick={() => void begin()} disabled={starting}>{starting ? "Starting…" : "Start now"}</Button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ----- In the call -----
  const sIdx = Math.min(live.stageIndex, p.stages.length - 1);
  const speaking = engine.phase === "speaking";
  const listening = engine.phase === "listening";
  const status = {
    intro: "",
    connecting: "Connecting…",
    speaking: "",
    thinking: "",
    listening: text ? "" : engine.autoTurns || !engine.canListen ? "Listening" : "Listening · pause or press Done when you've finished",
    paused: p.timed ? "Microphone off · the clock keeps running" : "Microphone off · take your time",
    ended: "",
  }[engine.phase];
  const showYou = !!engine.liveText && (listening || engine.phase === "paused" || engine.phase === "thinking");
  // Shown in the panel until the server has saved them: the answer being replied to, then the reply as it arrives.
  const replying = engine.phase === "thinking" || engine.phase === "speaking";
  const [lastTurn, beforeLast] = [live.turns[live.turns.length - 1], live.turns[live.turns.length - 2]];
  const sameText = (a: string, b: string) => a.trim() === b.trim();
  const answerSaved =
    (lastTurn?.speaker === "candidate" && sameText(lastTurn.text, engine.liveText)) ||
    (lastTurn?.speaker === "interviewer" && beforeLast?.speaker === "candidate" && sameText(beforeLast.text, engine.liveText));
  const pendingAnswer = replying && engine.liveText.trim() && !answerSaved ? engine.liveText : "";
  // Already in the transcript, including a repeat ("Welcome back. …" or "Repeat the question"), which says part of a saved turn again.
  const said = engine.interviewerText.replace(/^Welcome back\.\s*/, "").replace(/…$/, "").trim();
  const replySaved = !!said && live.turns.some((t) => t.speaker === "interviewer" && t.text.replace(/…$/, "").trim().endsWith(said));
  // A new reply, saved but not yet heard, stays out of the transcript until the interviewer starts saying it:
  // the opening before its first words, or the reply to the answer just sent.
  const unheard =
    engine.phase === "thinking" &&
    lastTurn?.speaker === "interviewer" &&
    !sameText(lastTurn.text, engine.interviewerText) &&
    (live.turns.length === 1 ? !engine.interviewerText.trim() : beforeLast?.speaker === "candidate" && sameText(beforeLast.text, engine.liveText));
  const turns = unheard ? live.turns.slice(0, -1) : live.turns;
  // With a voice, the reply shows once it's audible ("speaking"). Typing mode shows it as it streams in.
  const showsReply = engine.phase === "speaking" || (engine.phase === "thinking" && engine.kind === "text");
  const pendingReply = showsReply && engine.interviewerText.trim() && !replySaved ? engine.interviewerText : "";

  return (
    <div className="fixed inset-0 flex flex-col bg-[#1c1b19] text-[#ece9e4]">
      <div className="flex min-h-0 flex-1 gap-3 p-3 pb-0">
        {/* Main stage: the interviewer, camera off */}
        <div className="relative flex min-w-0 flex-1 items-center justify-center overflow-hidden rounded-2xl bg-[#2a2825]">
          <div className="absolute left-4 top-4 flex items-center gap-2 rounded-lg bg-black/30 px-3 py-1.5 text-sm">
            <span className="text-[#ece9e4]/70">
              {sIdx + 1} of {p.stages.length}
            </span>
            <span>{p.stages[sIdx]?.label}</span>
          </div>
          {status && (
            <div className="absolute left-1/2 top-4 -translate-x-1/2 rounded-full bg-black/30 px-3 py-1 text-sm text-[#ece9e4]/80">{status}</div>
          )}
          {(engine.notice || camError) && (
            <div className="absolute left-1/2 top-14 max-w-lg -translate-x-1/2 rounded-xl bg-[#f3ead8] px-4 py-2 text-sm text-[#7a5f2e]">{engine.notice || camError}</div>
          )}

          <div className="flex flex-col items-center">
            <SpeakingAvatar name={p.persona.displayName} size={148} active={speaking} levelRef={engine.levelRef} color="rgba(196, 140, 110, 0.45)" />
            {engine.phase === "thinking" && <span className="mt-6 animate-soft-pulse text-[#ece9e4]/60">…</span>}
          </div>

          <div className="absolute bottom-4 left-4 flex items-center gap-2 rounded-lg bg-black/30 px-3 py-1.5 text-sm">
            <span>{p.persona.displayName}</span>
            <span className="text-[#ece9e4]/60">{p.persona.kind === "verified" ? "AI twin" : "AI interviewer"}</span>
          </div>

          {/* Captions */}
          {(text ? p.panel !== "chat" : captions) && (engine.interviewerText || showYou) && (
            <div className="absolute bottom-16 left-4 right-4 flex justify-center md:right-[18rem]">
            <div className="w-full max-w-3xl space-y-1 rounded-xl bg-black/55 px-5 py-3 text-[17px] leading-relaxed">
              {showYou ? (
                <p>
                  <span className="font-medium">You: </span>
                  <span className="text-[#ece9e4]/85">{engine.liveText}</span>
                </p>
              ) : (
                <p>
                  <span className="font-medium">{first}: </span>
                  {engine.interviewerText}
                </p>
              )}
            </div>
            </div>
          )}

          {/* Self view */}
          <div className="absolute bottom-4 right-4 aspect-video w-52 overflow-hidden rounded-xl bg-[#3a3733] ring-1 ring-white/10 md:w-64">
            {cam ? (
              <SelfVideo stream={cam} />
            ) : (
              <div className="flex h-full items-center justify-center">
                <SpeakingAvatar name={you} size={56} active={listening && !text} levelRef={engine.levelRef} color="rgba(127, 154, 132, 0.55)" />
              </div>
            )}
            <span className="absolute bottom-1.5 left-2 flex items-center gap-1 rounded bg-black/40 px-1.5 py-0.5 text-xs">
              {micOff && !text && <I.MicOff width={12} height={12} />}
              You
            </span>
          </div>
        </div>

        {/* Side panel */}
        {p.panel !== "none" && (
          <aside className="flex w-[360px] shrink-0 flex-col overflow-hidden rounded-2xl bg-paper text-ink">
            <div className="flex items-center justify-between border-b border-line px-5 py-3">
              <span className="font-medium">
                {p.panel === "chat" ? (text ? "Interview" : "Type instead") : p.panel === "notes" ? (p.workspace === "code" ? "Code" : "Notes") : "Assessor view"}
              </span>
              <button aria-label="Close panel" className="text-muted hover:text-ink" onClick={() => p.setPanel("none")}>
                <I.Close width={18} height={18} />
              </button>
            </div>

            {p.panel === "chat" && (
              <>
                <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
                  {turns.map((t) => (
                    <div key={t.id} className={cx("flex", t.speaker === "candidate" && "justify-end")}>
                      <div className={cx("max-w-[88%] rounded-2xl px-3.5 py-2.5 text-[14px] leading-relaxed", t.speaker === "interviewer" ? "border border-line bg-card" : "bg-accent-soft")}>
                        {t.text}
                      </div>
                    </div>
                  ))}
                  {pendingAnswer && (
                    <div className="flex justify-end">
                      <div className="max-w-[88%] rounded-2xl bg-accent-soft px-3.5 py-2.5 text-[14px]">{pendingAnswer}</div>
                    </div>
                  )}
                  {(engine.phase === "thinking" || pendingReply) && (
                    <div className="max-w-[88%] rounded-2xl border border-line bg-card px-3.5 py-2.5 text-[14px] text-ink-soft">
                      {pendingReply || <span className="animate-soft-pulse">…</span>}
                    </div>
                  )}
                  {engine.queuedText && (
                    <div className="flex justify-end">
                      <div className="max-w-[88%] rounded-2xl bg-accent-soft px-3.5 py-2.5 text-[14px]">{engine.queuedText}</div>
                    </div>
                  )}
                  <div ref={transcriptEnd} />
                </div>
                <div className="border-t border-line p-3">
                  <textarea
                    value={draft}
                    rows={3}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        submitDraft();
                      }
                    }}
                    placeholder="Type your answer. Enter to send."
                    className="w-full resize-none rounded-xl border border-line-strong bg-card px-3 py-2 text-[14px] outline-none focus:border-accent"
                  />
                  <div className="mt-2 flex items-center justify-between gap-3">
                    <span className="text-xs text-muted">
                      {engine.phase === "speaking" ? `Sending now interrupts ${first}.` : engine.phase === "thinking" ? `${first} is preparing a reply…` : ""}
                    </span>
                    <Button className="px-4 py-1.5 text-sm" onClick={submitDraft} disabled={!draft.trim() || !canSend}>
                      Send
                    </Button>
                  </div>
                </div>
              </>
            )}

            {p.panel === "notes" && (
              <>
                <textarea
                  value={p.notes}
                  onChange={(e) => p.setNotes(e.target.value)}
                  spellCheck={p.workspace !== "code"}
                  placeholder={p.workspace === "code" ? "Write code or pseudocode here…" : "Structure, numbers, notes…"}
                  className={cx("flex-1 resize-none bg-card px-5 py-4 text-[14px] leading-relaxed outline-none", p.workspace === "code" && "font-mono")}
                />
                <div className="border-t border-line px-5 py-3 text-sm">
                  {engine.kind === "livekit" ? (
                    <Button variant="secondary" onClick={() => engine.sendText(`Here is what I wrote:\n${p.notes}`)} disabled={!p.notes.trim()}>
                      Share with {first}
                    </Button>
                  ) : (
                    <label className="flex items-center gap-2 text-ink-soft">
                      <input type="checkbox" checked={p.shareNotes} onChange={(e) => p.setShareNotes(e.target.checked)} />
                      Share with my next answer
                    </label>
                  )}
                </div>
              </>
            )}

            {p.panel === "assessor" && (
              <div className="flex-1 overflow-y-auto px-5 py-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-muted">Grader: {p.modelName.replace("interviewer", "grader")}</span>
                </div>
                <ul className="mt-4 space-y-3">
                  {live.coverage.map((c) => (
                    <li key={c.id}>
                      <div className="text-sm">{c.label}</div>
                      <Level level={Math.max(0, c.level)} showLabel={false} />
                    </li>
                  ))}
                </ul>
                {live.coachNote && (
                  <div className="mt-6">
                    <div className="text-xs uppercase tracking-wide text-muted">Note to interviewer</div>
                    <p className="mt-1 text-xs leading-relaxed text-ink-soft">{live.coachNote.replace("[coach] ", "")}</p>
                  </div>
                )}
              </div>
            )}
          </aside>
        )}
      </div>

      {/* Control bar */}
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-4 px-5 py-4">
        <div className="min-w-0 truncate text-sm text-[#ece9e4]/80">
          <span className={cx("tabular-nums", remaining !== null && remaining < 120000 && "text-[#e0b87a]")}>
            {remaining !== null ? `${fmtClock(remaining)} left` : p.settings.showTimer ? fmtClock(elapsed * 1000) : ""}
          </span>
          {(remaining !== null || p.settings.showTimer) && <span className="mx-2 text-[#ece9e4]/40">|</span>}
          <span>{p.roundLabel ? `${p.roundLabel} · ${p.jobTitle}` : p.jobTitle}</span>
        </div>

        <div className="flex items-center gap-3">
          {!text && (
            <CallButton label={micOff ? "Turn on microphone" : "Turn off microphone"} onClick={toggleMic} off={micOff}>
              {micOff ? <I.MicOff /> : <I.Mic />}
            </CallButton>
          )}
          <CallButton label={cam ? "Turn off camera" : "Turn on camera"} onClick={toggleCam} off={!cam}>
            {cam ? <I.Cam /> : <I.CamOff />}
          </CallButton>
          {!text && (
            <CallButton label={captions ? "Turn off captions" : "Turn on captions"} onClick={() => setCaptions(!captions)} off={false}>
              <span className={cx(!captions && "opacity-50")}><I.Captions /></span>
            </CallButton>
          )}
          {!text && (
            <CallButton label="Repeat the question" onClick={engine.repeat} disabled={engine.phase === "thinking"}>
              <I.Repeat />
            </CallButton>
          )}
          {!text && !engine.autoTurns && engine.canListen && listening && engine.liveText && (
            <button onClick={engine.submitNow} className="h-12 rounded-full bg-[#ece9e4] px-5 text-[15px] font-medium text-[#1c1b19] hover:bg-white">
              Done answering
            </button>
          )}
          <CallButton label="Leave the interview" onClick={() => setConfirmEnd(true)} tone="leave" disabled={ending}>
            <I.Leave />
          </CallButton>
        </div>

        <div className="flex items-center justify-end gap-1">
          <CallButton label={text ? "Interview chat" : "Type instead"} tone="panel" off={p.panel !== "chat"} onClick={() => togglePanel("chat")}>
            <I.Chat />
          </CallButton>
          {p.workspace !== "none" && (
            <CallButton label={p.workspace === "code" ? "Code" : "Notes"} tone="panel" off={p.panel !== "notes"} onClick={() => togglePanel("notes")}>
              {p.workspace === "code" ? <I.Code /> : <I.Notes />}
            </CallButton>
          )}
          {p.settings.assessorLens && (
            <CallButton label="Assessor view" tone="panel" off={p.panel !== "assessor"} onClick={() => togglePanel("assessor")}>
              <I.Insight />
            </CallButton>
          )}
        </div>
      </div>

      {confirmEnd && !ending && (
        <div className="fixed inset-0 z-20 flex items-center justify-center bg-black/40 px-6">
          <div className="w-full max-w-sm rounded-2xl bg-card p-6 text-ink shadow-xl">
            <div className="font-serif text-xl">Leave the interview?</div>
            <p className="mt-2 text-[15px] text-ink-soft">Your answers so far are saved, and you&apos;ll get feedback on them.</p>
            <div className="mt-6 flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setConfirmEnd(false)}>Stay</Button>
              <Button
                onClick={() => {
                  setConfirmEnd(false);
                  void finish();
                }}
              >
                Leave and get feedback
              </Button>
            </div>
          </div>
        </div>
      )}

      {ending && (
        <div className="fixed inset-0 z-20 flex items-center justify-center bg-[#1c1b19] px-6">
          <div className="max-w-sm animate-fade-in text-center">
            <div className="font-serif text-2xl">Thank you. That&apos;s the end of the interview.</div>
            <p className="mt-3 text-[#ece9e4]/70">Take a breath. Your feedback is being prepared.</p>
          </div>
        </div>
      )}
    </div>
  );
}
