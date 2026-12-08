"use client";

import { useCallback, useEffect, useRef, useState, type MutableRefObject, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Logo } from "../logo";
import { Avatar, Button, cx } from "../ui";
import { BrowserEngine, primeAudio } from "./browser-engine";
import { LiveKitEngine } from "./livekit-engine";
import { enableCloudVoice, naturalLanguage } from "./natural-voice";
import { Meter, SoundCheck } from "./sound-check";
import type { Engine, EngineOptions } from "./engine";
import * as I from "./icons";

interface RoomProps {
  id: string;
  persona: { displayName: string; role: string; headline: string; kind: string; voiceHint: "female" | "male" };
  jobTitle: string;
  company: string;
  planReady: boolean;
  minutes: number;
  /** The server has a Google key: Google's voice for the interviewer and Google's transcript of each answer. */
  googleVoice: boolean;
  stages: { id: string; label: string }[];
  initialStageIndex: number;
  initialTurns: { id: string; speaker: "interviewer" | "candidate"; text: string }[];
  settings: { speakingRate: number; naturalVoice: boolean };
  language: string;
  livekitConfigured: boolean;
  startedAt: string | null;
}

interface Live {
  stageIndex: number;
  stages: { id: string; label: string }[];
  wrappedUp: boolean;
  turns: { id: string; speaker: "interviewer" | "candidate"; text: string }[];
}

/** The interview: a sound check, then a voice call. Microphone only. */
export function Room(props: RoomProps) {
  const router = useRouter();
  // Before anything asks for a voice: with a Google key there is no voice to download.
  useState(() => {
    if (props.googleVoice) enableCloudVoice(props.language);
    return null;
  });
  const [live, setLive] = useState<Live>({
    stageIndex: props.initialStageIndex,
    stages: props.stages,
    wrappedUp: false,
    turns: props.initialTurns,
  });
  const [conn, setConn] = useState<{ url: string; token: string } | null | "none">(props.livekitConfigured ? null : "none");
  const [lkStarted, setLkStarted] = useState(false);

  const refresh = useCallback(async () => {
    // A dropped connection is not an error here: the next poll tries again.
    const res = await fetch(`/api/interviews/${props.id}/state`, { cache: "no-store" }).catch(() => null);
    if (!res?.ok) return false;
    const s = await res.json();
    setLive({ stageIndex: s.stageIndex, stages: s.stages, wrappedUp: s.wrappedUp, turns: s.turns });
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
    naturalVoice: props.googleVoice || props.settings.naturalVoice,
    cloudEars: props.googleVoice,
    rate: props.settings.speakingRate,
    resuming: props.initialTurns.length > 0,
    timed: false,
    lastInterviewerText: lastInterviewer,
    lastQuestionText: lastQuestion,
    getCode: () => undefined,
    afterReply: refresh,
  };

  const ui = (engine: Engine) => <RoomUI {...props} engine={engine} live={live} onEnded={() => router.push(`/interviews/${props.id}/report`)} />;

  if (conn === null) {
    return <div className="flex flex-1 items-center justify-center text-ink-soft">Connecting…</div>;
  }
  if (conn !== "none") {
    return (
      <LiveKitEngine opts={opts} conn={conn} started={lkStarted} onStart={() => setLkStarted(true)}>
        {ui}
      </LiveKitEngine>
    );
  }
  return (
    <BrowserEngine opts={opts} voice>
      {ui}
    </BrowserEngine>
  );
}

// ---------- Small building blocks ----------

/** The interviewer's tile: initials with rings that follow the voice. */
function SpeakingAvatar({ name, size, active, levelRef }: { name: string; size: number; active: boolean; levelRef: MutableRefObject<number> }) {
  const ring = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let raf = 0;
    let smooth = 0;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const tick = () => {
      const target = active ? Math.max(0.15, levelRef.current) : 0;
      smooth += (target - smooth) * 0.18;
      if (ring.current) {
        const a = reduce ? (active ? 6 : 0) : 4 + smooth * 16;
        const b = reduce ? (active ? 14 : 0) : 10 + smooth * 34;
        ring.current.style.boxShadow = active
          ? `0 0 0 ${a}px rgb(91 91 246 / 0.55), 0 0 0 ${b}px rgb(91 91 246 / 0.16), 0 0 80px 10px rgb(91 91 246 / 0.35)`
          : "0 0 0 1px rgb(255 255 255 / 0.08)";
      }
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [active, levelRef]);
  return (
    <div ref={ring} className="rounded-full transition-shadow duration-150" style={{ width: size, height: size }}>
      <Avatar name={name} size={size} />
    </div>
  );
}

function DockButton({
  label,
  onClick,
  active,
  disabled,
  children,
  tone = "default",
}: {
  label: string;
  onClick: () => void;
  /** Highlighted: e.g. the microphone is off. */
  active?: boolean;
  disabled?: boolean;
  children: ReactNode;
  tone?: "default" | "end";
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cx(
        "inline-flex h-12 items-center gap-2 rounded-full px-4 text-[14.5px] font-medium transition-colors disabled:opacity-40",
        tone === "end" && "bg-bad text-white hover:bg-bad-ink",
        tone === "default" && (active ? "bg-l1 text-room hover:bg-l1/90" : "bg-room-3 text-room-ink hover:bg-room-line"),
      )}
    >
      {children}
      <span>{label}</span>
    </button>
  );
}

function fmtClock(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

// ---------- The call ----------

function RoomUI(p: RoomProps & { engine: Engine; live: Live; onEnded: () => void }) {
  const { engine, live } = p;
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [ending, setEnding] = useState(false);
  const [startedAt, setStartedAt] = useState<string | null>(p.startedAt);
  const [now, setNow] = useState(() => Date.now());
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState("");
  const [micOff, setMicOff] = useState(false);
  const endedOnce = useRef(false);
  const first = p.persona.displayName.split(" ")[0];
  const wantNatural = engine.kind === "browser" && (p.googleVoice || (p.settings.naturalVoice && naturalLanguage(p.language)));

  const finish = useCallback(async () => {
    if (endedOnce.current) return;
    endedOnce.current = true;
    setEnding(true);
    engine.stop();
    await fetch(`/api/interviews/${p.id}/end`, { method: "POST" });
    setTimeout(p.onEnded, 1600);
  }, [engine, p]);

  useEffect(() => {
    if (engine.phase === "ended" && !endedOnce.current) void finish();
  }, [engine.phase, finish]);

  function toggleMic() {
    if (micOff) {
      setMicOff(false);
      engine.resume();
    } else {
      setMicOff(true);
      engine.pause();
    }
  }

  useEffect(() => {
    if (engine.phase === "intro") return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [engine.phase]);

  async function begin(natural: boolean) {
    // Must run inside the click, before any await, or Safari stays silent.
    primeAudio();
    setStarting(true);
    setStartError("");
    try {
      const res = await fetch(`/api/interviews/${p.id}/start`, { method: "POST" });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error);
      setStartedAt(d.startedAt ?? new Date().toISOString());
      setNow(Date.now());
      engine.start({ natural });
    } catch {
      setStartError("The interview couldn't start. Check your connection and try again.");
    }
    setStarting(false);
  }

  // ----- Before the call: the sound check -----
  if (engine.phase === "intro") {
    return (
      <SoundCheck
        id={p.id}
        persona={p.persona}
        jobTitle={p.jobTitle}
        company={p.company}
        language={p.language}
        voiceHint={p.persona.voiceHint}
        rate={p.settings.speakingRate}
        wantNatural={wantNatural}
        needsSpeech={engine.kind === "browser"}
        planReady={p.planReady}
        minutes={p.minutes}
        googleVoice={p.googleVoice}
        resuming={p.initialTurns.length > 0}
        starting={starting}
        notice={startError}
        onBegin={(natural) => void begin(natural)}
      />
    );
  }

  // ----- In the call -----
  const stages = live.stages;
  const sIdx = Math.min(live.stageIndex, Math.max(0, stages.length - 1));
  const speaking = engine.phase === "speaking";
  const listening = engine.phase === "listening";
  const thinking = engine.phase === "thinking" || engine.phase === "connecting";
  // Like a call: nothing that is said is written on screen. The interviewer's words appear only in a typed
  // interview, or when their voice could not be played.
  const caption = engine.kind === "text" || engine.unheard ? engine.interviewerText : "";
  const status = speaking
    ? `${first} is speaking`
    : thinking
      ? `${first} is thinking…`
      : engine.phase === "paused"
        ? "Microphone off · take your time"
        : listening
          ? engine.liveText
            ? "Listening"
            : "Your turn · answer out loud"
          : "";
  const elapsed = startedAt ? Math.max(0, now - new Date(startedAt).getTime()) : 0;

  return (
    <div className="room-wash fixed inset-0 flex flex-col text-room-ink">
      <header className="grid grid-cols-[1fr_auto_1fr] items-center gap-4 px-6 py-5">
        <Logo light />
        <div className="flex items-center gap-2 rounded-full border border-room-line bg-room-2/80 px-3.5 py-1.5 text-[13px] backdrop-blur">
          {stages.length > 0 && (
            <>
              <span className="flex gap-1" aria-hidden>
                {stages.map((s, i) => (
                  <span key={s.id} className={cx("h-1.5 w-5 rounded-full", i <= sIdx ? "bg-accent" : "bg-room-line")} />
                ))}
              </span>
              <span className="text-room-muted">
                {sIdx + 1} of {stages.length}
              </span>
              <span>{stages[sIdx]?.label}</span>
            </>
          )}
        </div>
        <div className="justify-self-end font-mono text-[13px] tabular-nums text-room-muted">{fmtClock(elapsed)}</div>
      </header>

      <main className="flex min-h-0 flex-1 flex-col items-center justify-center px-6">
        {engine.notice && (
          <p role="status" className="mb-6 max-w-lg rounded-2xl bg-l1-soft px-4 py-2.5 text-center text-sm text-l1-ink">
            {engine.notice}
          </p>
        )}
        <SpeakingAvatar name={p.persona.displayName} size={132} active={speaking} levelRef={engine.levelRef} />
        <div className="mt-6 text-center">
          <div className="font-display text-xl font-semibold">{p.persona.displayName}</div>
          <div className="text-sm text-room-muted">{p.persona.headline} · AI interviewer</div>
        </div>

        {caption && (
          <div className="mt-8 w-full max-w-2xl text-center" aria-live="polite">
            <p className="text-[21px] leading-relaxed">{caption}</p>
          </div>
        )}

        <div className="mt-7 flex min-h-[4.5rem] w-full max-w-2xl flex-col items-center gap-2">
          <div className={cx("inline-flex items-center gap-2 text-[13px]", listening ? "text-l3" : engine.phase === "paused" ? "text-l1" : "text-room-muted")}>
            {listening && <Meter levelRef={engine.levelRef} tone="bg-l3" />}
            {status}
          </div>
        </div>
      </main>

      <footer className="flex justify-center px-6 pb-7 pt-3">
        <div className="flex flex-wrap items-center justify-center gap-2 rounded-full border border-room-line bg-room-2/90 p-2 shadow-lift backdrop-blur">
          <DockButton label={micOff ? "Unmute" : "Mute"} onClick={toggleMic} active={micOff}>
            {micOff ? <I.MicOff /> : <I.Mic />}
          </DockButton>
          {!engine.autoTurns && engine.canListen && listening && engine.liveText && (
            <button onClick={engine.submitNow} className="h-12 rounded-full bg-room-ink px-5 text-[14.5px] font-medium text-room hover:bg-white">
              Done answering
            </button>
          )}
          <DockButton label="End interview" onClick={() => setConfirmEnd(true)} tone="end" disabled={ending}>
            <I.Leave />
          </DockButton>
        </div>
      </footer>

      {confirmEnd && !ending && (
        <div className="fixed inset-0 z-20 flex items-center justify-center bg-black/60 px-6 backdrop-blur-sm">
          <div className="w-full max-w-sm animate-fade-in rounded-3xl bg-card p-6 text-ink shadow-lift">
            <h2 className="text-xl font-semibold">End the interview?</h2>
            <p className="mt-2 text-[15px] text-ink-soft">Your answers so far are saved, and you&apos;ll get feedback on them.</p>
            <div className="mt-6 flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setConfirmEnd(false)}>
                Stay
              </Button>
              <Button
                variant="dark"
                onClick={() => {
                  setConfirmEnd(false);
                  void finish();
                }}
              >
                End and get feedback
              </Button>
            </div>
          </div>
        </div>
      )}

      {ending && (
        <div className="room-wash fixed inset-0 z-20 flex items-center justify-center px-6">
          <div className="max-w-sm animate-fade-in text-center">
            <h2 className="text-2xl font-semibold">That&apos;s the end of the interview.</h2>
            <p className="mt-3 text-room-muted">Take a breath. Your feedback is being prepared.</p>
          </div>
        </div>
      )}
    </div>
  );
}
