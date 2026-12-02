"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  LiveKitRoom,
  RoomAudioRenderer,
  useRoomContext,
  useTrackVolume,
  useTranscriptions,
  useVoiceAssistant,
} from "@livekit/components-react";
import type { Engine, EngineOptions, Phase } from "./engine";

interface Conn {
  url: string;
  token: string;
}

/**
 * LiveKit engine: WebRTC to the Python agent (Deepgram Flux STT, Cartesia TTS,
 * turn detection). The agent calls the same /reply endpoint, so the interview
 * logic is identical to the browser engine.
 */
export function LiveKitEngine({
  opts,
  conn,
  started,
  onStart,
  children,
}: {
  opts: EngineOptions;
  conn: Conn;
  started: boolean;
  onStart: () => void;
  children: (e: Engine) => ReactNode;
}) {
  const levelRef = useRef(0);
  if (!started) {
    const idle: Engine = {
      kind: "livekit",
      phase: "intro",
      interviewerText: opts.lastInterviewerText,
      liveText: "",
      levelRef,
      canListen: true,
      autoTurns: true,
      start: onStart,
      pause() {},
      resume() {},
      submitNow() {},
      sendText() {},
      repeat() {},
      timeUp() {},
      stop() {},
    };
    return <>{children(idle)}</>;
  }
  return (
    <LiveKitRoom serverUrl={conn.url} token={conn.token} connect audio video={false}>
      <RoomAudioRenderer />
      <Inner opts={opts} levelRef={levelRef}>
        {children}
      </Inner>
    </LiveKitRoom>
  );
}

function Inner({ opts, levelRef, children }: { opts: EngineOptions; levelRef: Engine["levelRef"]; children: (e: Engine) => ReactNode }) {
  const room = useRoomContext();
  const { state, agentTranscriptions, audioTrack } = useVoiceAssistant();
  const transcriptions = useTranscriptions();
  const volume = useTrackVolume(audioTrack);
  const [paused, setPaused] = useState(false);
  const [ended, setEnded] = useState(false);
  const afterReply = useRef(opts.afterReply);
  useEffect(() => {
    afterReply.current = opts.afterReply;
  }, [opts.afterReply]);

  useEffect(() => {
    levelRef.current = Math.min(1, volume * 3);
  }, [volume, levelRef]);

  // After each time the agent finishes speaking, check whether the interview ended.
  const prev = useRef(state);
  useEffect(() => {
    if (prev.current === "speaking" && state !== "speaking") {
      afterReply.current().then((done) => {
        if (done) {
          setEnded(true);
          room.disconnect();
        }
      });
    }
    prev.current = state;
  }, [state, room]);

  const lastAgent = agentTranscriptions.length ? agentTranscriptions[agentTranscriptions.length - 1].text : "";
  const mine = transcriptions.filter((t) => t.participantInfo.identity === room.localParticipant.identity);
  const liveText = mine.length ? mine[mine.length - 1].text : "";

  const phase: Phase = ended
    ? "ended"
    : state === "speaking"
      ? "speaking"
      : state === "thinking"
        ? "thinking"
        : state === "listening" || state === "idle"
          ? paused
            ? "paused"
            : "listening"
          : "connecting";

  const sendText = (text: string) =>
    (room.localParticipant as unknown as { sendText(t: string, o: { topic: string }): Promise<unknown> }).sendText(text, { topic: "lk.chat" });

  const engine: Engine = useMemo(
    () => ({
      kind: "livekit",
      phase,
      interviewerText: lastAgent || opts.lastInterviewerText,
      liveText,
      levelRef,
      canListen: true,
      autoTurns: true,
      start() {},
      pause() {
        if (opts.timed) return; // timed interviews can't be paused
        setPaused(true);
        void room.localParticipant.setMicrophoneEnabled(false);
      },
      resume() {
        setPaused(false);
        void room.localParticipant.setMicrophoneEnabled(true);
      },
      submitNow() {},
      sendText(text: string) {
        void sendText(text);
      },
      repeat() {
        void sendText("Could you repeat the question, please?");
      },
      timeUp() {
        void sendText("__time_up__");
      },
      stop() {
        setEnded(true);
        room.disconnect();
      },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [phase, lastAgent, liveText, room],
  );

  return <>{children(engine)}</>;
}
