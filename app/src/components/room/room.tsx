"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Logo } from "../logo";
import { Avatar, Badge, Button, cx, Level } from "../ui";
import { Orb } from "./orb";
import { BrowserEngine } from "./browser-engine";
import { LiveKitEngine } from "./livekit-engine";
import type { Engine, EngineOptions } from "./engine";

interface RoomProps {
  id: string;
  persona: { displayName: string; role: string; kind: string; voiceHint: "female" | "male" };
  jobTitle: string;
  company: string;
  modelName: string;
  stages: { id: string; label: string }[];
  initialStageIndex: number;
  initialTurns: { id: string; speaker: "interviewer" | "candidate"; text: string }[];
  medium: "voice" | "text";
  mode: "exam" | "coach";
  settings: { captions: boolean; showTimer: boolean; assessorLens: boolean; speakingRate: number };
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
  const [panel, setPanel] = useState<"none" | "notes">("none");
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
  const opts: EngineOptions = {
    id: props.id,
    language: props.language,
    voiceHint: props.persona.voiceHint,
    rate: props.settings.speakingRate,
    resuming: props.initialTurns.length > 0,
    timed: props.timed,
    lastInterviewerText: lastInterviewer,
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

function RoomUI(
  p: RoomProps & {
    engine: Engine;
    live: Live;
    notes: string;
    setNotes: (s: string) => void;
    shareNotes: boolean;
    setShareNotes: (b: boolean) => void;
    panel: "none" | "notes";
    setPanel: (p: "none" | "notes") => void;
    onEnded: () => void;
  },
) {
  const { engine, live } = p;
  const [typing, setTyping] = useState(p.medium === "text");
  const [draft, setDraft] = useState("");
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [ending, setEnding] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [deadline, setDeadline] = useState<string | null>(p.deadlineAt);
  const [now, setNow] = useState(() => Date.now());
  const [confirmStart, setConfirmStart] = useState(false);
  const [starting, setStarting] = useState(false);
  const [paywall, setPaywall] = useState(false);
  const timeUpSent = useRef(false);
  const endedOnce = useRef(false);
  const transcriptEnd = useRef<HTMLDivElement>(null);
  const first = p.persona.displayName.split(" ")[0];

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

  async function begin() {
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
    engine.start();
  }

  useEffect(() => {
    if (p.timed || !p.settings.showTimer || engine.phase === "intro") return;
    const t = setInterval(() => setElapsed((e) => e + 1), 1000);
    return () => clearInterval(t);
  }, [p.timed, p.settings.showTimer, engine.phase]);

  useEffect(() => {
    transcriptEnd.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [live.turns.length, engine.interviewerText]);

  const submitDraft = () => {
    const t = draft.trim();
    if (!t) return;
    setDraft("");
    engine.sendText(t);
  };

  const status = {
    intro: "",
    connecting: "Connecting…",
    speaking: `${first} is speaking`,
    thinking: "",
    listening: engine.autoTurns
      ? "Listening. Take your time."
      : engine.canListen
        ? "Listening. Take your time, then press Done or just pause."
        : "Type your answer below.",
    paused: "Paused. Take as long as you need.",
    ended: "",
  }[engine.phase];

  const stages = p.stages;
  const sIdx = Math.min(live.stageIndex, stages.length - 1);
  const text = p.medium === "text";

  return (
    <div className="flex min-h-screen flex-col">
      <header className="flex flex-wrap items-center gap-x-6 gap-y-3 border-b border-line px-6 py-4">
        <Logo href="/home" />
        <ol className="flex flex-1 flex-wrap items-center gap-x-4 gap-y-1 text-sm" aria-label="Interview stages">
          {stages.map((s, i) => (
            <li key={s.id} className={cx("flex items-center gap-2", i === sIdx ? "text-ink" : i < sIdx ? "text-ink-soft" : "text-muted")}>
              <span className={cx("h-2 w-2 rounded-full", i < sIdx ? "bg-sage" : i === sIdx ? "bg-accent" : "bg-line-strong")} />
              {s.label}
            </li>
          ))}
        </ol>
        {remaining !== null && engine.phase !== "intro" ? (
          <span className={cx("text-sm tabular-nums", remaining < 120000 ? "text-sand" : "text-ink-soft")} aria-live="off">
            {Math.floor(remaining / 60000)}:{String(Math.floor((remaining % 60000) / 1000)).padStart(2, "0")} left
          </span>
        ) : (
          !p.timed &&
          p.settings.showTimer &&
          engine.phase !== "intro" && (
            <span className="text-sm tabular-nums text-muted">
              {Math.floor(elapsed / 60)}:{String(elapsed % 60).padStart(2, "0")}
            </span>
          )
        )}
        <Button variant="ghost" onClick={() => setConfirmEnd(true)} disabled={ending}>End interview</Button>
      </header>

      <div className="flex flex-1">
        <main className="flex flex-1 flex-col items-center px-6">
          {engine.notice && <div className="mt-6 max-w-xl rounded-xl bg-sand-soft px-4 py-3 text-sm text-sand">{engine.notice}</div>}
          {paywall && (
            <div className="mt-6 max-w-xl rounded-xl bg-paper-deep px-4 py-3 text-sm text-ink-soft">
              You have no interviews left on your plan. You can{" "}
              <a href="/pricing" className="text-accent hover:underline">start a free Pro week or buy a pack</a>, or{" "}
              <a href="/contribute" className="text-accent hover:underline">share a real interview</a> to get one more. Nothing was used.
            </div>
          )}
          {remaining !== null && remaining > 0 && remaining < 120000 && engine.phase !== "intro" && (
            <div className="mt-6 text-sm text-sand">About {Math.ceil(remaining / 60000)} minute{remaining > 60000 ? "s" : ""} left.</div>
          )}

          {!text ? (
            <div className="flex w-full max-w-2xl flex-1 flex-col items-center justify-center py-10 text-center">
              <Orb phase={engine.phase} levelRef={engine.levelRef} />
              <div className="mt-4 font-medium">{p.persona.displayName}</div>
              <div className="text-sm text-ink-soft">
                {p.persona.kind === "verified" ? "AI twin · " : "AI interviewer · "}
                {p.persona.role}
              </div>

              {engine.phase === "intro" ? (
                <div className="mt-10 w-full max-w-md animate-fade-in">
                  <IntroPanel
                  first={first}
                  timed={p.timed}
                  durationMin={p.durationMin}
                  expired={remaining === 0}
                  starting={starting}
                  onStart={() => (p.timed ? setConfirmStart(true) : void begin())}
                  onFinish={() => void finish()}
                />
                </div>
              ) : (
                <>
                  <div className="mt-6 h-6 text-sm text-muted">
                    {engine.phase === "thinking" ? <span className="animate-soft-pulse">…</span> : status}
                  </div>
                  {p.settings.captions && engine.interviewerText && (
                    <p className="mt-4 max-w-xl font-serif text-[22px] leading-snug text-ink">{engine.interviewerText}</p>
                  )}
                  {engine.liveText && (engine.phase === "listening" || engine.phase === "paused" || engine.phase === "thinking") && (
                    <p className="mt-6 max-w-xl text-[15px] text-muted">
                      <span className="text-ink-soft">You: </span>
                      {engine.liveText}
                    </p>
                  )}
                </>
              )}
            </div>
          ) : (
            <div className="flex w-full max-w-2xl flex-1 flex-col py-8">
              {engine.phase === "intro" ? (
                <div className="m-auto w-full max-w-md text-center">
                  <Avatar name={p.persona.displayName} size={64} verified={p.persona.kind === "verified"} />
                  <div className="mt-4">
                    <IntroPanel
                  first={first}
                  timed={p.timed}
                  durationMin={p.durationMin}
                  expired={remaining === 0}
                  starting={starting}
                  onStart={() => (p.timed ? setConfirmStart(true) : void begin())}
                  onFinish={() => void finish()}
                />
                  </div>
                </div>
              ) : (
                <div className="space-y-5">
                  {live.turns.map((t) => (
                    <div key={t.id} className={cx("flex", t.speaker === "candidate" && "justify-end")}>
                      <div
                        className={cx(
                          "max-w-[85%] rounded-2xl px-4 py-3 text-[15px] leading-relaxed",
                          t.speaker === "interviewer" ? "bg-card border border-line" : "bg-accent-soft text-ink",
                        )}
                      >
                        {t.text}
                      </div>
                    </div>
                  ))}
                  {engine.phase === "thinking" && engine.liveText && !live.turns.some((t) => t.text === engine.liveText) && (
                    <div className="flex justify-end">
                      <div className="max-w-[85%] rounded-2xl bg-accent-soft px-4 py-3 text-[15px]">{engine.liveText}</div>
                    </div>
                  )}
                  {engine.phase === "thinking" && (
                    <div className="max-w-[85%] rounded-2xl border border-line bg-card px-4 py-3 text-[15px] text-ink-soft">
                      {engine.interviewerText && !live.turns.some((t) => t.text === engine.interviewerText.trim()) ? (
                        engine.interviewerText
                      ) : (
                        <span className="animate-soft-pulse">…</span>
                      )}
                    </div>
                  )}
                  <div ref={transcriptEnd} />
                </div>
              )}
            </div>
          )}
        </main>

        {p.panel === "notes" && (
          <aside className="flex w-full max-w-[440px] flex-col border-l border-line bg-card">
            <div className="flex items-center justify-between border-b border-line px-5 py-3">
              <span className="font-medium">{p.workspace === "code" ? "Code" : "Notes"}</span>
              <button className="text-sm text-muted hover:text-ink" onClick={() => p.setPanel("none")}>Close</button>
            </div>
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
          </aside>
        )}

        {p.settings.assessorLens && engine.phase !== "intro" && (
          <aside className="hidden w-[300px] border-l border-line bg-paper px-5 py-5 lg:block">
            <div className="flex items-center justify-between">
              <span className="font-medium">Assessor view</span>
              <Badge>Demo</Badge>
            </div>
            <p className="mt-1 text-xs text-muted">Grader: {p.modelName.replace("interviewer", "grader")}</p>
            <ul className="mt-4 space-y-3">
              {live.coverage.map((c) => (
                <li key={c.id}>
                  <div className="text-sm">
                    {c.label}
                    {c.mustCover && <span className="text-muted"> ·</span>}
                  </div>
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
          </aside>
        )}
      </div>

      {engine.phase !== "intro" && !ending && (
        <footer className="border-t border-line bg-paper px-6 py-4">
          {typing && (
            <div className="mx-auto mb-3 flex max-w-2xl gap-2">
              <textarea
                value={draft}
                rows={text ? 3 : 2}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    submitDraft();
                  }
                }}
                placeholder="Type your answer. Enter to send, Shift+Enter for a new line."
                className="flex-1 resize-none rounded-xl border border-line-strong bg-card px-3.5 py-2.5 text-[15px] outline-none focus:border-accent"
                disabled={engine.phase === "thinking" || engine.phase === "speaking"}
              />
              <Button className="self-end" onClick={submitDraft} disabled={!draft.trim() || engine.phase === "thinking" || engine.phase === "speaking"}>Send</Button>
            </div>
          )}
          <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-center gap-2">
            {!text && !engine.autoTurns && engine.canListen && (
              <Button onClick={engine.submitNow} disabled={engine.phase !== "listening" || !engine.liveText}>Done answering</Button>
            )}
            {!text &&
              (p.timed ? (
                <span className="px-3 text-sm text-muted">Timed · no pausing</span>
              ) : engine.phase === "paused" ? (
                <Button variant="secondary" onClick={engine.resume}>Resume</Button>
              ) : (
                <Button variant="secondary" onClick={engine.pause} disabled={engine.phase !== "listening"}>Pause</Button>
              ))}
            {!text && (
              <Button variant="ghost" onClick={engine.repeat} disabled={engine.phase === "thinking"}>Repeat question</Button>
            )}
            {!text && (
              <Button variant="ghost" onClick={() => setTyping(!typing)}>{typing ? "Hide typing" : "Type instead"}</Button>
            )}
            {p.workspace !== "none" && (
              <Button variant="ghost" onClick={() => p.setPanel(p.panel === "notes" ? "none" : "notes")}>
                {p.workspace === "code" ? "Code" : "Notes"}
              </Button>
            )}
          </div>
          <p className="mt-3 text-center text-xs text-muted">
            {p.persona.kind === "verified" ? "AI twin created with the interviewer's consent" : "AI interviewer, not a real person"} · audio is not recorded
            {p.timed ? " · timed: the clock keeps running" : p.mode === "coach" ? " · coach mode: ask for a hint any time" : ""}
          </p>
        </footer>
      )}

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

      {confirmEnd && !ending && (
        <div className="fixed inset-0 z-20 flex items-center justify-center bg-ink/20 px-6">
          <div className="w-full max-w-sm rounded-2xl bg-card p-6 shadow-xl">
            <div className="font-serif text-xl">End the interview?</div>
            <p className="mt-2 text-[15px] text-ink-soft">Your answers so far are saved, and you&apos;ll get feedback on them.</p>
            <div className="mt-6 flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setConfirmEnd(false)}>Keep going</Button>
              <Button onClick={() => { setConfirmEnd(false); void finish(); }}>End and get feedback</Button>
            </div>
          </div>
        </div>
      )}

      {ending && (
        <div className="fixed inset-0 z-20 flex items-center justify-center bg-paper/95 px-6">
          <div className="max-w-sm text-center animate-fade-in">
            <div className="font-serif text-2xl">Thank you. That&apos;s the end of the interview.</div>
            <p className="mt-3 text-ink-soft">Take a breath. Your feedback is being prepared.</p>
          </div>
        </div>
      )}
    </div>
  );
}

function IntroPanel({
  first,
  timed,
  durationMin,
  expired,
  starting,
  onStart,
  onFinish,
}: {
  first: string;
  timed: boolean;
  durationMin: number;
  expired: boolean;
  starting: boolean;
  onStart: () => void;
  onFinish: () => void;
}) {
  if (timed && expired) {
    return (
      <div>
        <p className="text-ink-soft">The time for this interview has run out. Your answers are saved.</p>
        <Button className="mt-6" onClick={onFinish}>Get feedback</Button>
      </div>
    );
  }
  if (!timed) {
    return (
      <div>
        <p className="text-ink-soft">
          When you&apos;re ready, start the interview. {first} will introduce the format first. This interview is untimed, so you can pause at any point.
        </p>
        <Button className="mt-6" onClick={onStart} disabled={starting}>{starting ? "Starting…" : "Start the interview"}</Button>
      </div>
    );
  }
  return (
    <div className="text-left">
      <div className="rounded-2xl border border-line bg-card p-5">
        <div className="font-medium">Timed interview · {durationMin} minutes</div>
        <ul className="mt-3 space-y-2 text-[15px] text-ink-soft">
          <li>The clock starts when you press Start and can&apos;t be paused.</li>
          <li>One interview is used from your plan at that moment, not before.</li>
          <li>Before you start, make sure you have a quiet place, a working microphone, and {durationMin} free minutes.</li>
        </ul>
      </div>
      <div className="mt-6 text-center">
        <Button onClick={onStart} disabled={starting}>Start the timed interview</Button>
      </div>
    </div>
  );
}
