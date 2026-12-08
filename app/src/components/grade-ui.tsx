import { levelFor } from "@/lib/assess";
import { LEVELS, READINESS_LABEL, READINESS_LEVEL } from "@/lib/grade";
import type { Report } from "@/lib/types";
import { cx } from "./ui";

/** Full class names per level, so the stylesheet keeps them. Colours are never used without a number or label. */
export const LEVEL_STYLE = [
  { bar: "bg-l0", soft: "bg-l0-soft", ink: "text-l0-ink", border: "border-l0/50", top: "border-t-l0", left: "border-l-l0" },
  { bar: "bg-l1", soft: "bg-l1-soft", ink: "text-l1-ink", border: "border-l1/50", top: "border-t-l1", left: "border-l-l1" },
  { bar: "bg-l2", soft: "bg-l2-soft", ink: "text-l2-ink", border: "border-l2/50", top: "border-t-l2", left: "border-l-l2" },
  { bar: "bg-l3", soft: "bg-l3-soft", ink: "text-l3-ink", border: "border-l3/50", top: "border-t-l3", left: "border-l-l3" },
] as const;

const at = (level: number) => LEVEL_STYLE[Math.max(0, Math.min(3, level))];

/** Three segments, filled up to the level, in the level's colour. */
export function LevelBar({ level, className }: { level: number; className?: string }) {
  return (
    <span className={cx("inline-flex gap-1", className)} aria-hidden>
      {[1, 2, 3].map((i) => (
        <span key={i} className={cx("h-2 w-7 rounded-full", i <= level ? cx(at(level).bar, "animate-grow-x") : "bg-paper-deep")} style={{ animationDelay: `${i * 70}ms` }} />
      ))}
    </span>
  );
}

export function LevelLabel({ level, className }: { level: number; className?: string }) {
  const l = Math.max(0, Math.min(3, level));
  return (
    <span className={cx("font-medium", at(l).ink, className)}>
      <span className="font-mono">{l}</span> · {LEVELS[l].label}
    </span>
  );
}

/** The four levels with their colours, shown wherever grades are. */
export function LevelLegend({ className }: { className?: string }) {
  return (
    <ul className={cx("flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-muted", className)}>
      {LEVELS.map((l) => (
        <li key={l.level} className="inline-flex items-center gap-1.5">
          <span className={cx("h-2.5 w-2.5 rounded-[3px]", at(l.level).bar)} aria-hidden />
          {l.level} {l.label}
        </li>
      ))}
    </ul>
  );
}

/** "8 / 12" in the colour of its readiness label. */
export function ScoreChip({ total, max, readiness, className }: { total: number; max: number; readiness: Report["readiness"]; className?: string }) {
  const s = at(READINESS_LEVEL[readiness]);
  return (
    <span className={cx("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-mono text-[12.5px] font-medium", s.soft, s.ink, className)} title={READINESS_LABEL[readiness]}>
      <span className={cx("h-1.5 w-1.5 rounded-full", s.bar)} aria-hidden />
      {total} / {max}
    </span>
  );
}

/** An assessment's "81 / 100" in the colour of its level. */
export function AssessChip({ score, className }: { score: number; className?: string }) {
  const level = levelFor(score);
  const s = at(level.style);
  return (
    <span className={cx("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-mono text-[12.5px] font-medium", s.soft, s.ink, className)} title={level.label}>
      <span className={cx("h-1.5 w-1.5 rounded-full", s.bar)} aria-hidden />
      {score} / 100
    </span>
  );
}

export function ReadinessPill({ readiness, className }: { readiness: Report["readiness"]; className?: string }) {
  const s = at(READINESS_LEVEL[readiness]);
  return (
    <span className={cx("inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[13px] font-semibold", s.soft, s.ink, s.border, className)}>
      <span className={cx("h-2 w-2 rounded-full", s.bar)} aria-hidden />
      {READINESS_LABEL[readiness]}
    </span>
  );
}
