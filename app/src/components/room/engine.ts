import type { MutableRefObject } from "react";

export type Phase = "intro" | "connecting" | "speaking" | "listening" | "paused" | "thinking" | "ended";

/** What the room UI needs from a voice transport (browser speech or LiveKit). */
export interface Engine {
  kind: "browser" | "livekit" | "text";
  phase: Phase;
  interviewerText: string;
  liveText: string;
  levelRef: MutableRefObject<number>;
  canListen: boolean;
  autoTurns: boolean;
  notice?: string;
  start(): void;
  pause(): void;
  resume(): void;
  submitNow(): void;
  sendText(text: string): void;
  repeat(): void;
  /** Timed interviews: the clock ran out. The interviewer closes the interview. */
  timeUp(): void;
  stop(): void;
}

export interface EngineOptions {
  id: string;
  language: string;
  voiceHint: "female" | "male";
  rate: number;
  resuming: boolean;
  timed: boolean;
  lastInterviewerText: string;
  getCode: () => string | undefined;
  /** Called after each interviewer reply. Resolves true when the interview has ended. */
  afterReply: () => Promise<boolean>;
}
