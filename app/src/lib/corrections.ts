import type { Interview } from "./types";

/**
 * Speech recognition mishears names and terms ("PFL" for "EPFL"). When an interview ends, a model lists the
 * words it most likely got wrong (see correctTranscript in ai.ts), and this file applies them to a copy of each
 * answer. Only the grading and the feedback read that copy: the interview itself ran on what was heard, and
 * `text` keeps it.
 */
export interface Fix {
  turnId: string;
  from: string;
  to: string;
}

const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const letters = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

/** How many letters differ between two strings (insertions, deletions, substitutions). */
function distance(a: string, b: string) {
  let row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}

/**
 * A fix replaces a few misheard words by the few that were said, and those sound alike ("pie torch", "PyTorch").
 * Anything longer, or words that share little, would be rewriting the answer, so it is refused.
 */
export function sane(from: string, to: string) {
  const a = from.trim();
  const b = to.trim();
  if (!a || !b || a.toLowerCase() === b.toLowerCase() || words(a) > 4 || words(b) > 4) return false;
  if (words(a) === 1 && words(b) === 1) return true;
  const [x, y] = [letters(a), letters(b)];
  return distance(x, y) / Math.max(x.length, y.length, 1) <= 0.7;
}

/** `text` with one fix applied to whole words only, or null if the misheard words aren't in it. */
export function applyFix(text: string, from: string, to: string): string | null {
  const re = new RegExp(`(?<![\\p{L}\\p{N}])${escape(from.trim()).replace(/\s+/g, "\\s+")}(?![\\p{L}\\p{N}])`, "giu");
  if (!re.test(text)) return null;
  re.lastIndex = 0;
  return text.replace(re, () => to.trim());
}

/** Apply the model's list to the interview's answers. Returns the fixes that were really made. */
export function correctTurns(iv: Interview, proposed: { turn: number; from: string; to: string }[]): Fix[] {
  const made: Fix[] = [];
  for (const p of proposed) {
    const t = iv.turns[p.turn];
    if (!t || t.speaker !== "candidate" || !sane(p.from, p.to)) continue;
    const next = applyFix(t.corrected ?? t.text, p.from, p.to);
    if (next === null) continue;
    t.corrected = next;
    made.push({ turnId: t.id, from: p.from.trim(), to: p.to.trim() });
  }
  return made;
}

/** The same fixes on a short quote taken from one answer (the grader's notes were written on what was heard). */
export function correctQuote(quote: string, turnId: string, fixes: Fix[] = []) {
  let out = quote;
  for (const f of fixes) if (f.turnId === turnId) out = applyFix(out, f.from, f.to) ?? out;
  return out;
}
