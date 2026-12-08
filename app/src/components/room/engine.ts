import type { MutableRefObject } from "react";

export type Phase = "intro" | "connecting" | "speaking" | "listening" | "paused" | "thinking" | "ended";

/** What the room UI needs from a voice transport (browser speech or LiveKit). */
export interface Engine {
  kind: "browser" | "livekit" | "text";
  phase: Phase;
  interviewerText: string;
  /** The interviewer's voice could not be played: the room then shows their words, which it otherwise doesn't. */
  unheard?: boolean;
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
  /** Resolves whether the answer reached the server (the browser engine), so the UI can give it back if not. */
  sendText(text: string): Promise<boolean> | void;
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
  /** The server has a Google key: Google transcribes the microphone recording, and the browser's recognition stays off. */
  cloudEars: boolean;
  rate: number;
  resuming: boolean;
  timed: boolean;
  lastInterviewerText: string;
  /** The last interviewer line that asked something, for "Repeat" when the last line didn't. */
  lastQuestionText: string;
  getCode: () => string | undefined;
  /** Called after each interviewer reply. Resolves true when the interview has ended. */
  afterReply: () => Promise<boolean>;
}
