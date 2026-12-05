/**
 * How the natural voice cuts a reply into parts, and when each part plays.
 *
 * Parts are generated one at a time on the device while the part before plays, so the interviewer pauses
 * whenever a part takes longer to generate than the one before it takes to play: typically a short
 * "Thanks, Alex." followed by a long question. So:
 * - the first part is short, so the interviewer starts talking quickly;
 * - each later part may only be as much longer as this device can keep up with;
 * - parts break at the end of a sentence where possible, otherwise at a comma, colon or dash;
 * - before a sentence starts, playback waits a moment if a later part wouldn't arrive in time, so any
 *   unavoidable pause falls between sentences, never in the middle of one.
 */

export const FIRST_PART = 50;
const MIN_PART = 25;
const MAX_PART = 160;

const ENDS_SENTENCE = /[.!?…]["')\]]*$/;
export const endsSentence = (text: string) => ENDS_SENTENCE.test(text.trim());

/** Positions just after each sentence end or clause break that is followed by more text. */
function breaks(text: string, re: RegExp) {
  return [...text.matchAll(re)].map((m) => (m.index ?? 0) + m[0].length).filter((i) => i >= MIN_PART);
}

/**
 * Where to cut `text` for the next part of about `target` characters: an index into `text`, or -1 to wait
 * for more of the reply to arrive. `first`: the reply's first part, which goes out as soon as it can.
 */
export function nextBreak(text: string, target: number, final: boolean, first: boolean): number {
  const limit = Math.round(target * 1.3);
  if (final && text.trim().length <= limit) return text.trim() ? text.length : -1;
  // Later parts aren't urgent (earlier ones are still playing): wait until there's enough text to choose well.
  if (!final && !first && text.length < limit) return -1;
  const sentences = breaks(text, /[.!?…]["')\]]*\s+/g);
  const clauses = breaks(text, /[,;:—–]\s+/g);
  const sentence = sentences.filter((i) => i <= limit).pop();
  if (sentence !== undefined) return sentence;
  const clause = clauses.filter((i) => i <= limit && i >= target * 0.6).pop();
  if (clause !== undefined) return clause;
  const later = [...sentences, ...clauses].filter((i) => i > limit).sort((a, b) => a - b)[0];
  if (later !== undefined) return later;
  return final ? text.length : -1;
}

/** Size of the next part, from the last one and how fast this device generates speech (generation time ÷ speech time). */
export function nextTarget(lastChars: number, speedRatio: number) {
  const growth = Math.min(2.5, Math.max(1.1, 0.9 / Math.max(0.05, speedRatio)));
  return Math.min(MAX_PART, Math.max(FIRST_PART, Math.round(lastChars * growth)));
}

export interface Part {
  chars: number;
  endsSentence: boolean;
  /** performance.now() when its text went to the voice. */
  requestedAt: number;
  /** Set once generated. */
  readyAt?: number;
  durMs?: number;
}

/**
 * How long to wait before playing part `i` so that every later part known so far is ready when its turn comes.
 * Between sentences a pause of up to `allowanceMs` is accepted; in the middle of a sentence none is.
 * `est` predicts a part's generation and playing time from its length.
 */
export function waitBefore(parts: Part[], i: number, now: number, est: (chars: number) => { genMs: number; audioMs: number }, allowanceMs: number) {
  let wait = 0;
  let offset = parts[i].durMs ?? est(parts[i].chars).audioMs;
  let prevReady = parts[i].readyAt ?? now;
  for (let k = i + 1; k < parts.length; k++) {
    const p = parts[k];
    // Generation is one part at a time: this one starts when it was requested and the one before is done.
    const ready = p.readyAt ?? Math.max(p.requestedAt, prevReady) + est(p.chars).genMs;
    const allowance = parts[k - 1].endsSentence ? allowanceMs : 0;
    wait = Math.max(wait, ready - (now + offset) - allowance);
    prevReady = ready;
    offset += p.durMs ?? est(p.chars).audioMs;
  }
  return wait;
}
