import type { DB, Goal, Interview } from "./types";
import { fieldCompetencies, FIELDS } from "./fields";

const READY_SCORE = { building: 1, nearly: 2, ready: 3 } as const;

/** Progress towards a goal, computed from its linked interviews. */
export function goalProgress(db: DB, goal: Goal) {
  const linked = Object.values(db.interviews)
    .filter((iv) => iv.goalId === goal.id && !iv.drillCompetency)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const done = linked.filter((iv) => iv.report);
  const drills = Object.values(db.interviews).filter((iv) => iv.goalId === goal.id && iv.drillCompetency && iv.report).length;
  const trend = done.map((iv) => ({
    id: iv.id,
    date: iv.endedAt ?? iv.createdAt,
    score: READY_SCORE[iv.report!.readiness],
    avg: iv.report!.competencies.reduce((s, c) => s + c.level, 0) / Math.max(1, iv.report!.competencies.length),
  }));
  const latest = done[done.length - 1]?.report;
  const daysLeft = goal.targetDate ? Math.ceil((new Date(goal.targetDate).getTime() - Date.now()) / 86400000) : null;
  return {
    linked,
    done,
    drills,
    pct: Math.min(100, Math.round((done.length / Math.max(1, goal.targetInterviews)) * 100)),
    trend,
    latest,
    daysLeft,
    focus: latest ? latest.competencies.filter((c) => c.level <= 1).slice(0, 3) : [],
  };
}

/** Competencies the candidate can choose to practise next, from their fields. */
export function practiceOptions(db: DB) {
  const seen = new Set<string>();
  const out: { id: string; label: string; field: string }[] = [];
  for (const f of db.profile.fields) {
    for (const c of fieldCompetencies(f)) {
      if (seen.has(c.id)) continue;
      seen.add(c.id);
      out.push({ id: c.id, label: c.label, field: FIELDS[f].label });
    }
  }
  return out;
}

/** Automatic progress on each chosen focus area: latest level and sessions that covered it. */
export function practiceNextStats(db: DB) {
  const ivs = Object.values(db.interviews)
    .filter((iv) => iv.report)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const opts = practiceOptions(db);
  return db.profile.home.practiceNext.map((id) => {
    const withIt = ivs.filter((iv) => iv.report!.competencies.some((c) => c.id === id && c.evidence.length > 0) || iv.drillCompetency === id);
    const last = [...ivs].reverse().find((iv) => iv.report!.competencies.some((c) => c.id === id));
    const level = last?.report!.competencies.find((c) => c.id === id)?.level ?? null;
    const latestInterview: Interview | undefined = [...ivs].reverse()[0];
    return {
      id,
      label: opts.find((o) => o.id === id)?.label ?? id.replace(/_/g, " "),
      level,
      sessions: withIt.length,
      drillFrom: latestInterview?.id,
    };
  });
}
