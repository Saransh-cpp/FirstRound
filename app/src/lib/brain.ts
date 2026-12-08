import type Anthropic from "@anthropic-ai/sdk";
import { getInterview, newId, readDB, updateInterview } from "./db";
import { isOffline, prewarmTurn, streamTurn, type Usage } from "./claude";
import { interviewerSystem } from "./prompts";
import { assessAnswer, companyFor } from "./ai";
import { mockInterviewerReply } from "./mock";
import { assessReply } from "./assess-brain";
import type { Assessment, Interview } from "./types";

/**
 * The interview brain. Both voice transports (browser speech and the LiveKit
 * agent) call `replyStream`, so there is one implementation of the interview.
 */

function addUsage(iv: Interview, u: Usage | null) {
  if (!u) return;
  iv.usage.inputTokens += u.inputTokens;
  iv.usage.outputTokens += u.outputTokens;
  iv.usage.usd += u.usd;
}

export function stageOf(iv: Interview) {
  const stages = iv.plan?.stages ?? [];
  return stages[Math.min(iv.stageIndex, Math.max(0, stages.length - 1))];
}

export function coverageSummary(iv: Interview) {
  const comps = iv.plan?.competencies ?? [];
  const strong: string[] = [];
  const partly: string[] = [];
  const notYet: string[] = [];
  for (const c of comps) {
    const lvl = iv.coverage[c.id]?.level ?? -1;
    if (lvl >= 2) strong.push(c.label);
    else if (lvl >= 0) partly.push(c.label);
    else if (c.mustCover) notYet.push(c.label);
  }
  return { strong, partly, notYet };
}

/** Remaining time for timed interviews, or null when untimed / not started. */
export function timeLeftMs(iv: Interview) {
  if (!iv.timed || !iv.deadlineAt) return null;
  return new Date(iv.deadlineAt).getTime() - Date.now();
}

/** In timed interviews, stages follow the clock (stage share = its share of planned answers). */
function timedStageIndex(iv: Interview) {
  const left = timeLeftMs(iv);
  if (left === null || !iv.plan) return iv.stageIndex;
  const total = iv.durationMin * 60000;
  const elapsed = Math.max(0, total - left) / total;
  if (elapsed >= 1) return iv.plan.stages.length;
  const sum = iv.plan.stages.reduce((s, x) => s + x.turns, 0);
  let acc = 0;
  for (let i = 0; i < iv.plan.stages.length; i++) {
    acc += iv.plan.stages[i].turns / sum;
    if (elapsed < acc) return i;
  }
  return iv.plan.stages.length - 1;
}

function fmtLeft(ms: number) {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** Private note for the interviewer's next turn (built from the grader's last assessment). */
export function coachNote(iv: Interview): string {
  const plan = iv.plan!;
  const total = plan.stages.length;
  if (iv.stageIndex >= total)
    return `[coach] ${iv.timed ? "The interview time is up. " : ""}Time to wrap up now. If the candidate just asked a question, answer it briefly and generically first. Then thank them, say feedback will be ready in a minute, and say goodbye.`;
  const st = stageOf(iv);
  const last = iv.assessments[iv.assessments.length - 1];
  const { strong, partly, notYet } = coverageSummary(iv);
  const next = plan.questions.find(
    (q) => q.stage === st.id && !iv.turns.some((t) => t.speaker === "interviewer" && t.text.includes(q.text.slice(0, 40))),
  );
  const parts = [
    `[coach] Stage ${iv.stageIndex + 1} of ${total}: ${st.label}. Goal: ${st.goal}`,
    strong.length ? `Shown well: ${strong.join(", ")}.` : "",
    partly.length ? `Partly shown: ${partly.join(", ")}.` : "",
    notYet.length ? `Not yet shown: ${notYet.join(", ")}.` : "",
  ];
  if (iv.stageTurns === 0 && iv.stageIndex > 0) {
    parts.push(`Move into this stage now with a short transition.${next ? ` Suggested question: ${next.text}` : ""}`);
  } else if (last && last.nextMove.type === "follow_up") {
    parts.push(`Next: a follow-up. ${last.nextMove.hint}`);
  } else if (next) {
    parts.push(`Next: ${next.text}`);
  } else if (last) {
    parts.push(`Next: ${last.nextMove.hint}`);
  }
  if (st.id === "questions") parts.push("Invite the candidate's questions. Answer briefly and generically; don't invent company facts.");
  const left = timeLeftMs(iv);
  if (left !== null) {
    parts.push(`Timed interview: ${fmtLeft(left)} of ${iv.durationMin}:00 left.`);
    if (left < 2 * 60000 && st.id !== "questions") parts.push("Time is nearly up: close this topic and ask if they have one quick question.");
  }
  return parts.filter(Boolean).join(" ");
}

function toMessages(iv: Interview, note: string, trailingUser?: string): Anthropic.MessageParam[] {
  const msgs: Anthropic.MessageParam[] = [{ role: "user", content: "(The candidate has joined the call.)" }];
  iv.turns.forEach((t, i) => {
    if (t.speaker === "interviewer") return msgs.push({ role: "assistant", content: t.text });
    const answer = t.code ? `${t.text}\n<candidate_code>\n${t.code}\n</candidate_code>` : t.text;
    // Make an interruption explicit: the rest of the interviewer's line was never heard.
    const cutIn = iv.turns[i - 1]?.interrupted ? "(The candidate cut in here; they did not hear the rest of what you were saying.)\n" : "";
    msgs.push({ role: "user", content: `${cutIn}${answer || "(silence)"}` });
  });
  if (trailingUser) msgs.push({ role: "user", content: trailingUser });
  // Coach note as a mid-conversation system message: keeps the cached prefix intact.
  msgs.push({ role: "system", content: note } as unknown as Anthropic.MessageParam);
  return msgs;
}

/** Record a candidate answer and advance the stage machine. Returns the new turn id. */
function recordAnswer(id: string, text: string, opts: { clientTurnId?: string; durationMs?: number; code?: string; heard?: string }) {
  let turnId = "";
  let isNew = false;
  updateInterview(id, (iv) => {
    if (opts.clientTurnId) {
      const existing = iv.turns.find((t) => t.clientTurnId === opts.clientTurnId);
      if (existing) {
        turnId = existing.id;
        return;
      }
    }
    // The candidate cut the interviewer off: keep only what they heard, so the transcript and the
    // interviewer's own memory don't claim the rest was said.
    const last = iv.turns[iv.turns.length - 1];
    const heard = opts.heard?.trim();
    if (heard && last?.speaker === "interviewer" && heard.length < last.text.trim().length) {
      last.text = /[?!]$/.test(heard) ? heard : `${heard.replace(/[\s.,;:]+$/, "")}…`;
      last.interrupted = true;
    }
    const st = stageOf(iv);
    turnId = newId("t");
    isNew = true;
    iv.turns.push({
      id: turnId,
      speaker: "candidate",
      text,
      at: new Date().toISOString(),
      stage: st?.id ?? "",
      clientTurnId: opts.clientTurnId,
      durationMs: opts.durationMs,
      code: opts.code,
    });
    // Stage machine: count answers in this stage, advance when its budget is used.
    const wantsTime = /\b(moment|give me a (sec|second)|let me think)\b/i.test(text) && text.split(/\s+/).length < 12;
    if (iv.timed) {
      // Timed: stages follow the clock, not the number of answers.
      iv.stageTurns += 1;
      let idx = Math.max(iv.stageIndex, timedStageIndex(iv));
      // A fast candidate may finish a stage early; move on, but leave the last stage and the end to the clock.
      if (st && iv.stageTurns >= st.turns && iv.stageIndex < iv.plan!.stages.length - 2) idx = Math.max(idx, iv.stageIndex + 1);
      if (idx !== iv.stageIndex) {
        iv.stageIndex = idx;
        iv.stageTurns = 0;
      }
    } else if (!wantsTime) {
      iv.stageTurns += 1;
      const candTurns = iv.turns.filter((t) => t.speaker === "candidate").length;
      const budget = iv.plan!.stages.reduce((s, x) => s + x.turns, 0);
      if (st && iv.stageTurns >= st.turns) {
        iv.stageIndex += 1;
        iv.stageTurns = 0;
      }
      if (candTurns >= budget + 4) iv.stageIndex = iv.plan!.stages.length; // safety cap
    }
  });
  return { turnId, isNew };
}

/** Grade an answer in the background and fold it into coverage. */
export async function gradeTurn(id: string, turnId: string) {
  const iv = getInterview(id);
  if (!iv?.plan) return;
  const idx = iv.turns.findIndex((t) => t.id === turnId);
  const answer = iv.turns[idx];
  const question = [...iv.turns.slice(0, idx)].reverse().find((t) => t.speaker === "interviewer");
  if (!answer || answer.text.split(/\s+/).length < 3) return;
  try {
    const { data, usage } = await assessAnswer(iv, question?.text ?? "", answer.text, question?.competency);
    updateInterview(id, (cur) => {
      const a: Assessment = { ...data, turnId, at: new Date().toISOString() };
      cur.assessments.push(a);
      for (const u of a.updates) {
        const prev = cur.coverage[u.competency] ?? { level: 0, quotes: [] };
        cur.coverage[u.competency] = {
          level: Math.max(prev.level, u.level),
          quotes: u.quote ? [...prev.quotes, u.quote].slice(-4) : prev.quotes,
        };
      }
      // Grader may suggest moving on once the stage has had at least one answer.
      if (!cur.timed && a.nextMove.type === "advance_stage" && cur.stageTurns >= 1 && cur.stageIndex < cur.plan!.stages.length - 1) {
        const st = stageOf(cur);
        if (st && cur.stageTurns >= Math.ceil(st.turns / 2)) {
          cur.stageIndex += 1;
          cur.stageTurns = 0;
        }
      }
      cur.coachNote = coachNote(cur);
      addUsage(cur, usage);
    });
  } catch (err) {
    console.error("grader failed", err);
  }
}

/**
 * Handle one candidate answer (or the opening when text is empty) and stream
 * the interviewer's reply. Returns the text stream and a grading promise.
 */
export async function replyStream(
  id: string,
  input: { text: string; clientTurnId?: string; durationMs?: number; code?: string; timeUp?: boolean; heard?: string; continues?: boolean },
): Promise<{ stream: AsyncGenerator<string>; grading: Promise<void> | null }> {
  const before = getInterview(id);
  if (!before?.plan) throw new Error("Interview is not ready");
  // An assessment follows its own fixed ladder of questions.
  if (before.assess) return assessReply(id, input);

  // Timed interview ran out: record any partial answer, then the interviewer wraps up.
  if (input.timeUp) {
    if (before.wrappedUp) return { stream: (async function* () {})(), grading: null };
    if (input.text.trim()) recordAnswer(id, input.text, input);
    updateInterview(id, (iv) => {
      iv.stageIndex = iv.plan!.stages.length;
    });
    return wrapUpStream(id, !input.text.trim());
  }

  // Opening line: already written by the planner. No model call needed.
  if (!input.text.trim()) {
    const alreadyOpened = before.turns.some((t) => t.speaker === "interviewer");
    const text = alreadyOpened ? "I'm still here whenever you're ready." : before.plan.opening;
    if (!alreadyOpened) {
      updateInterview(id, (iv) => {
        iv.turns.push({ id: newId("t"), speaker: "interviewer", text, at: new Date().toISOString(), stage: stageOf(iv)?.id ?? "" });
        iv.coachNote = coachNote(iv);
      });
    }
    // While the candidate listens and answers, get the interviewer's first reply ready to start.
    const db = readDB();
    prewarmTurn(before.models.interviewer, interviewerSystem(before, db.personas[before.personaId], db.profile, companyFor(before.job.companySlug)));
    return { stream: (async function* () { yield text; })(), grading: null };
  }

  const { turnId, isNew } = recordAnswer(id, input.text, input);
  if (!isNew) {
    // Same answer sent again (e.g. after a reconnect): repeat the reply we already gave.
    const cur = getInterview(id)!;
    const idx = cur.turns.findIndex((t) => t.id === turnId);
    const prev = cur.turns.slice(idx + 1).find((t) => t.speaker === "interviewer");
    if (prev) return { stream: (async function* () { yield prev.text; })(), grading: null };
  }
  const grading = isNew ? gradeTurn(id, turnId) : null;
  // Offline grading is instant, so use it for this reply rather than the next one.
  if (isOffline() && grading) await grading;

  const iv = getInterview(id)!;
  const note = coachNote(iv);
  const wrapping = iv.stageIndex >= iv.plan!.stages.length;
  const db = readDB();
  const persona = db.personas[iv.personaId];
  const company = companyFor(iv.job.companySlug);

  const save = (text: string, usage: Usage | null, competency?: string) => {
    updateInterview(id, (cur) => {
      cur.turns.push({
        id: newId("t"),
        speaker: "interviewer",
        text: text.trim(),
        at: new Date().toISOString(),
        stage: stageOf(cur)?.id ?? "",
        competency,
      });
      cur.coachNote = note;
      if (wrapping) cur.wrappedUp = true;
      addUsage(cur, usage);
    });
  };

  if (isOffline()) {
    const last = iv.assessments[iv.assessments.length - 1];
    const { text, competency } = mockInterviewerReply(iv, input.text, last);
    async function* gen() {
      // Small pause so the offline demo feels like a person, not an instant reply.
      await new Promise((r) => setTimeout(r, 450));
      const words = text.split(" ");
      for (let i = 0; i < words.length; i++) yield (i ? " " : "") + words[i];
      save(text, null, competency);
    }
    return { stream: gen(), grading };
  }

  const system = interviewerSystem(iv, persona, db.profile, company);
  const stream = streamTurn(iv.models.interviewer, system, toMessages(iv, note), (text, usage) => save(text, usage));
  return { stream, grading };
}

/** The interviewer's closing line when a timed interview runs out. */
function wrapUpStream(id: string, noAnswer: boolean): { stream: AsyncGenerator<string>; grading: null } {
  const iv = getInterview(id)!;
  const note = coachNote(iv);
  const save = (text: string, usage: Usage | null) =>
    updateInterview(id, (cur) => {
      cur.turns.push({ id: newId("t"), speaker: "interviewer", text: text.trim(), at: new Date().toISOString(), stage: "wrap" });
      cur.wrappedUp = true;
      addUsage(cur, usage);
    });
  if (isOffline()) {
    const text = "We're out of time, so let's stop here. Thank you, your feedback will be ready in a minute. Goodbye, and good luck.";
    return {
      stream: (async function* () {
        yield text;
        save(text, null);
      })(),
      grading: null,
    };
  }
  const db = readDB();
  const system = interviewerSystem(iv, db.personas[iv.personaId], db.profile, companyFor(iv.job.companySlug));
  const msgs = toMessages(iv, note, noAnswer ? "(The interview time is up.)" : undefined);
  return { stream: streamTurn(iv.models.interviewer, system, msgs, (text, usage) => save(text, usage)), grading: null };
}
