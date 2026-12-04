import type { MutableRefObject } from "react";

export type Phase = "intro" | "connecting" | "speaking" | "listening" | "paused" | "thinking" | "ended";

/** What the room UI needs from a voice transport (browser speech or LiveKit). */
export interface Engine {
  kind: "browser" | "livekit" | "text";
  phase: Phase;
  interviewerText: string;
  liveText: string;
  /** An answer typed while the interviewer had the floor; sent as soon as they finish. */
  queuedText: string;
  levelRef: MutableRefObject<number>;
  canListen: boolean;
  autoTurns: boolean;
  notice?: string;
  /** natural: false starts with the browser's own voice even if the natural one is ready. */
  start(options?: { natural?: boolean }): void;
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
  /** Picks a stable natural voice per interviewer. */
  voiceKey: string;
  naturalVoice: boolean;
  rate: number;
  resuming: boolean;
  timed: boolean;
  lastInterviewerText: string;
  getCode: () => string | undefined;
  /** Called after each interviewer reply. Resolves true when the interview has ended. */
  afterReply: () => Promise<boolean>;
}
