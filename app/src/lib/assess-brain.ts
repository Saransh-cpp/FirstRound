import { getInterview, newId, readDB, updateInterview } from "./db";
import type { Usage } from "./claude";
import { ack, GENERIC_FOLLOW_UP, PARTS, transitionTo } from "./assess";
import { judgeAnswer, type Judged } from "./assess-ai";
import type { AssessItem, Interview } from "./types";

/**
 * The assessment's side of the interview. Unlike a practice interview, the interviewer does not improvise:
 * every candidate gets the same ladder on every item, so two scores can be compared.
 *
 *   1. the question;
 *   2. if an expected element is missing: one open follow-up;
 *   3. if one is still missing: one pointed hint that names it (two elements at most);
 *   4. then the next item, whatever the answer.
 *
 * A model checks each answer against the item's expected elements (see judgeAnswer). That check only decides
 * the follow-ups. The score is graded after the interview, on the corrected transcript.
 */

type Input = { text: string; clientTurnId?: string; durationMs?: number; timeUp?: boolean; heard?: string; continues?: boolean };
type Reply = { stream: AsyncGenerator<string>; grading: Promise<void> | null };

const say = (text: string): Reply => ({ stream: (async function* () { yield text; })(), grading: null });
const silent = (): Reply => ({ stream: (async function* () {})(), grading: null });

const now = () => new Date().toISOString();
const lowerFirst = (text: string) => (/^[A-Z][a-z' ]/.test(text) && !/^I\b/.test(text) ? text.charAt(0).toLowerCase() + text.slice(1) : text);
const partId = (item?: AssessItem) => PARTS.find((p) => p.part === item?.part)?.id ?? "";

function closing() {
  const first = readDB().profile.name.split(" ")[0];
  return `That was my last question. Thank you${first ? `, ${first}` : ""}. Your results will be ready in about a minute. Goodbye, and good luck.`;
}

/** What the interviewer says next, and where that leaves the ladder. */
function nextMove(iv: Interview, item: AssessItem, judged: Judged) {
  const state = iv.assess!;
  const acked = ack(iv.turns.filter((t) => t.speaker === "candidate").length);
  if (judged.kind === "aside" && state.asides < 2) {
    return { text: judged.aside || "Of course, take your time.", item, aside: true as const };
  }
  // The answer broke off (a pause taken for its end): no rung is used, and what comes next continues the same answer.
  if (judged.kind === "unfinished" && state.asides < 3) return { text: "Go on, take your time.", item, goOn: true as const };
  const missing = item.elements.filter((e) => !judged.covered.includes(e.id));
  if (missing.length && state.step === 0) return { text: `${acked} ${judged.followUp || GENERIC_FOLLOW_UP}`, item, rung: 1 };
  // The hint names what is still missing: two elements at most, so it stays one spoken question.
  if (missing.length && state.step === 1) return { text: [acked, missing[0].hint, missing[1] ? `And: ${lowerFirst(missing[1].hint)}` : ""].filter(Boolean).join(" "), item, rung: 2 };
  const next = state.items[state.itemIndex + 1];
  if (!next) return { text: closing(), done: true as const };
  return { text: [acked, transitionTo(next, item), next.question].filter(Boolean).join(" "), item: next, rung: 0, advance: true as const };
}

export async function assessReply(id: string, input: Input): Promise<Reply> {
  const before = getInterview(id);
  if (!before?.plan || !before.assess) throw new Error("Interview is not ready");
  // An assessment has no clock.
  if (input.timeUp) return silent();
  const text = input.text.trim();

  // The opening: the greeting the planner wrote, then the first item.
  if (!text) {
    if (before.turns.some((t) => t.speaker === "interviewer")) return say("I'm still here whenever you're ready.");
    const first = before.assess.items[0];
    const opening = `${before.plan.opening} ${first.question}`;
    updateInterview(id, (iv) => {
      iv.turns.push({ id: newId("t"), speaker: "interviewer", text: opening, at: now(), stage: partId(first), item: first.id, rung: 0 });
    });
    return say(opening);
  }

  // The same answer sent twice (a reconnect): say again what was said.
  if (input.clientTurnId) {
    const idx = before.turns.findIndex((t) => t.clientTurnId === input.clientTurnId);
    const prev = idx >= 0 ? before.turns.slice(idx + 1).find((t) => t.speaker === "interviewer") : undefined;
    if (prev) return say(prev.text);
  }

  // The candidate spoke on over the interviewer's reply: that reply is taken back, the ladder returns to where it
  // stood, and the answer is judged again with what was added. Nothing is skipped and no step is used twice.
  const tail = before.turns.slice(-2);
  const undo = input.continues && before.assess.undo && tail.length === 2 && tail[0].id === before.assess.undo.turnId && tail[0].speaker === "candidate" && tail[1].speaker === "interviewer" ? before.assess.undo : undefined;
  const state = undo ? { ...before.assess, itemIndex: undo.itemIndex, step: undo.step, asides: undo.asides } : before.assess;
  const item = state.items[state.itemIndex];
  // Something said after the goodbye.
  if (!item) return say("Thank you. Your results are on their way.");

  const turnId = undo ? undo.turnId : newId("t");
  const answered = updateInterview(id, (iv) => {
    if (undo) {
      const st = iv.assess!;
      st.itemIndex = undo.itemIndex;
      st.step = undo.step;
      st.asides = undo.asides;
      if (undo.covered) st.live[item.id] = undo.covered;
      else delete st.live[item.id];
      st.undo = undefined;
      iv.wrappedUp = false;
      iv.stageIndex = Math.max(0, PARTS.findIndex((p) => p.part === item.part));
      iv.turns.pop();
      const mine = iv.turns[iv.turns.length - 1];
      mine.text = `${mine.text} ${text}`.trim();
      mine.durationMs = (mine.durationMs ?? 0) + (input.durationMs ?? 0) || undefined;
      mine.clientTurnId = input.clientTurnId;
      mine.aside = undefined;
      return;
    }
    // The candidate cut in: keep only what they heard of the interviewer's line.
    const last = iv.turns[iv.turns.length - 1];
    const heard = input.heard?.trim();
    if (heard && last?.speaker === "interviewer" && heard.length < last.text.trim().length) {
      last.text = /[?!]$/.test(heard) ? heard : `${heard.replace(/[\s.,;:]+$/, "")}…`;
      last.interrupted = true;
    }
    iv.turns.push({ id: turnId, speaker: "candidate", text, at: now(), stage: partId(item), clientTurnId: input.clientTurnId, durationMs: input.durationMs, item: item.id, rung: state.step });
  });

  let judged: Judged;
  let usage: Usage | null = null;
  try {
    ({ judged, usage } = await judgeAnswer(answered, item));
  } catch (err) {
    // Without the check, the ladder still runs: every rung is asked, in general words.
    console.error("assessment check failed", err);
    judged = { kind: "answer", covered: [], followUp: GENERIC_FOLLOW_UP, aside: "" };
  }

  const move = nextMove(answered, item, judged);
  updateInterview(id, (iv) => {
    const st = iv.assess!;
    const mine = iv.turns.find((t) => t.id === turnId);
    st.undo = { turnId, itemIndex: st.itemIndex, step: st.step, asides: st.asides, covered: st.live[item.id] };
    if (usage) {
      iv.usage.inputTokens += usage.inputTokens;
      iv.usage.outputTokens += usage.outputTokens;
      iv.usage.usd += usage.usd;
    }
    if ("goOn" in move) {
      st.asides += 1;
      iv.turns.push({ id: newId("t"), speaker: "interviewer", text: move.text, at: now(), stage: partId(item), item: item.id, aside: true });
      return;
    }
    if ("aside" in move) {
      if (mine) mine.aside = true;
      st.asides += 1;
      iv.turns.push({ id: newId("t"), speaker: "interviewer", text: move.text, at: now(), stage: partId(item), item: item.id, aside: true });
      return;
    }
    st.live[item.id] = judged.covered;
    if ("done" in move) {
      st.itemIndex = st.items.length;
      st.step = 0;
      iv.stageIndex = iv.plan!.stages.length;
      iv.wrappedUp = true;
      iv.turns.push({ id: newId("t"), speaker: "interviewer", text: move.text, at: now(), stage: "wrap" });
      return;
    }
    if ("advance" in move) {
      st.itemIndex += 1;
      st.step = 0;
      st.asides = 0;
    } else {
      st.step = move.rung;
    }
    iv.stageIndex = Math.max(0, PARTS.findIndex((p) => p.part === move.item.part));
    iv.turns.push({ id: newId("t"), speaker: "interviewer", text: move.text, at: now(), stage: partId(move.item), item: move.item.id, rung: move.rung });
  });
  return say(move.text);
}
