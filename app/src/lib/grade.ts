import type { Interview, Report } from "./types";

/**
 * One grading system for every interview.
 * - Four levels, 0 to 3, each with a fixed meaning (the grader and the report use the same text).
 * - A total: the sum of the area levels, out of 3 per area (12 for a first-round interview).
 * - The readiness label follows the total by a fixed rule, not the model's impression.
 */
export const LEVELS = [
  { level: 0, label: "Not shown yet", means: "It did not come up in your answers, so there is nothing to grade yet." },
  { level: 1, label: "Developing", means: "The point is there, but it is vague or hard to follow, with no concrete example." },
  { level: 2, label: "Solid", means: "A structured answer with one concrete example and your own part made clear." },
  { level: 3, label: "Strong", means: "A specific example with its result and what you learned from it. It would stand out." },
] as const;

/** The same rubric, as one line for the grader and report prompts. */
export const RUBRIC = LEVELS.map((l) => `${l.level} ${l.label.toLowerCase()}: ${l.means}`).join(" ");

export const clampLevel = (n: number) => Math.max(0, Math.min(3, Math.round(n)));

export const READINESS_LABEL: Record<Report["readiness"], string> = {
  building: "Building",
  nearly: "Nearly there",
  ready: "Ready",
};

/** Below half: building. From three quarters: ready. For 12 points: 0–5, 6–8, 9–12. */
export function readinessFor(total: number, max: number): Report["readiness"] {
  const share = max > 0 ? total / max : 0;
  return share >= 0.75 ? "ready" : share >= 0.5 ? "nearly" : "building";
}

export function scoreOf(report: Pick<Report, "competencies">) {
  const total = report.competencies.reduce((s, c) => s + clampLevel(c.level), 0);
  const max = report.competencies.length * 3;
  return { total, max, readiness: readinessFor(total, max) };
}

/** Level colour by readiness, so a score and its label always share a colour. */
export const READINESS_LEVEL: Record<Report["readiness"], 1 | 2 | 3> = { building: 1, nearly: 2, ready: 3 };

/**
 * Make a report follow the standard: exactly the planned areas, in the planned order,
 * levels 0–3, and the readiness label computed from the total.
 */
export function standardize<R extends Omit<Report, "delivery">>(report: R, planned: { id: string; label: string }[]): R {
  const byId = new Map(report.competencies.map((c) => [c.id, c]));
  const competencies = planned.map((p) => {
    const c = byId.get(p.id);
    return c
      ? { ...c, label: p.label, level: clampLevel(c.level) }
      : {
          id: p.id,
          label: p.label,
          level: 0,
          evidence: [],
          wentWell: "This didn't come up yet.",
          toImprove: "Bring it in yourself next time with one specific situation.",
          strongerAnswer: "",
          drillQuestion: `Tell me about a time that shows your ${p.label.toLowerCase()}.`,
        };
  });
  return { ...report, competencies, readiness: scoreOf({ competencies }).readiness };
}

const when = (iv: Interview) => iv.endedAt ?? iv.createdAt;

/** Finished full interviews (not short practice rounds), oldest first. */
export function finishedInterviews(all: Interview[]) {
  return all.filter((iv) => iv.report && !iv.drillCompetency).sort((a, b) => when(a).localeCompare(when(b)));
}

const sameAreas = (a: Report, b: Report) =>
  a.competencies.length === b.competencies.length && a.competencies.every((c) => b.competencies.some((x) => x.id === c.id));

/** Earlier interviews graded on the same areas as this one, oldest first. Only these can be compared like for like. */
export function earlierComparable(all: Interview[], current: Interview) {
  if (!current.report) return [];
  return finishedInterviews(all).filter((iv) => iv.id !== current.id && when(iv) < when(current) && sameAreas(iv.report!, current.report!));
}

export interface AreaTrend {
  id: string;
  label: string;
  level: number;
  /** Change since the previous comparable interview; null when there is none. */
  delta: number | null;
  /** Levels in the last interviews, oldest first, this one included. */
  past: number[];
}

export function areaTrends(current: Report, earlier: Interview[], keep = 3): AreaTrend[] {
  const prev = earlier[earlier.length - 1]?.report;
  return current.competencies.map((c) => {
    const levelIn = (r: Report) => clampLevel(r.competencies.find((x) => x.id === c.id)?.level ?? 0);
    const level = clampLevel(c.level);
    return {
      id: c.id,
      label: c.label,
      level,
      delta: prev ? level - levelIn(prev) : null,
      past: [...earlier.slice(-(keep - 1)).map((iv) => levelIn(iv.report!)), level],
    };
  });
}

/** One sentence on what changed, for the score card. */
export function changeSummary(trends: AreaTrend[]) {
  const names = (list: AreaTrend[]) => list.map((t) => t.label).join(" and ");
  const up = trends.filter((t) => (t.delta ?? 0) > 0);
  const down = trends.filter((t) => (t.delta ?? 0) < 0);
  const parts: string[] = [];
  if (up.length) parts.push(`Stronger on ${names(up)}.`);
  if (down.length) parts.push(`${names(down)} dropped.`);
  if (!up.length && !down.length) parts.push("Every area is at the same level as last time.");
  return parts.join(" ");
}
