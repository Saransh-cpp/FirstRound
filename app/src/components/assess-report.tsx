import { ASSESS_LEVELS, CONTENT_SHARE, levelFor, PART_WEIGHT, PARTS, RULES, RUNG_LABEL, RUNG_POINTS } from "@/lib/assess";
import { FORM_RULES, type AssessResult, type Interview, type Persona } from "@/lib/types";
import { fmtDate } from "@/lib/view";
import { LEVEL_STYLE } from "./grade-ui";
import { Rating } from "./report-bits";
import { TranscriptCard } from "./transcript-card";
import { Avatar, Card, cx, Eyebrow, LinkButton } from "./ui";

const when = (iv: { endedAt?: string; createdAt: string }) => iv.endedAt ?? iv.createdAt;
const pct = (share: number) => `${Math.round(share * 100)}%`;
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** Where an element came: the colour runs from "said unprompted" to "missing", always with its label and points. */
const RUNG_STYLE = [LEVEL_STYLE[3], LEVEL_STYLE[2], LEVEL_STYLE[1]];

function RungChip({ rung }: { rung: number }) {
  const s = rung < 0 ? LEVEL_STYLE[0] : RUNG_STYLE[rung];
  return (
    <span className={cx("inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[12.5px] font-medium", s.soft, s.ink)}>
      {rung < 0 ? "Missing" : RUNG_LABEL[rung]}
      <span className="font-mono opacity-70">{rung < 0 ? 0 : RUNG_POINTS[rung]}</span>
    </span>
  );
}

function Score({ score, className }: { score: number; className?: string }) {
  const s = LEVEL_STYLE[levelFor(score).style];
  return (
    <span className={cx("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-mono text-[12.5px] font-medium", s.soft, s.ink, className)}>
      <span className={cx("h-1.5 w-1.5 rounded-full", s.bar)} aria-hidden />
      {score} / 100
    </span>
  );
}

/** The result of an assessment: one score, its three parts, and for every question what was covered and when. */
export function AssessReport({ iv, result: r, persona, earlier }: { iv: Interview; result: AssessResult; persona: Persona; earlier: Interview[] }) {
  const items = iv.assess!.items;
  const level = levelFor(r.overall);
  const tone = LEVEL_STYLE[level.style];
  const prev = earlier[earlier.length - 1];
  const diff = prev ? r.overall - prev.assess!.result!.overall : null;
  const next = [...ASSESS_LEVELS].reverse().find((l) => l.from > r.overall);
  const headline =
    diff === null
      ? "This is your baseline."
      : diff > 0
        ? `Up ${plural(diff, "point")} since ${fmtDate(when(prev))}.`
        : diff < 0
          ? `Down ${plural(-diff, "point")} since ${fmtDate(when(prev))}.`
          : `Same score as on ${fmtDate(when(prev))}.`;
  const incomplete = r.answered < r.planned;
  // Open the question that scored lowest.
  const openId = [...r.items].sort((a, b) => a.score - b.score)[0]?.itemId;
  const labelOf = (itemId: string) => items.find((i) => i.id === itemId)?.label ?? "";

  return (
    <div className="animate-fade-in space-y-10">
      <header>
        <Eyebrow>Assessment · {fmtDate(when(iv))}</Eyebrow>
        <h1 className="mt-2 text-[34px] font-semibold leading-tight">{iv.job.title}</h1>
        <div className="mt-3 flex flex-wrap items-center gap-2.5 text-ink-soft">
          <Avatar name={persona.displayName} size={26} />
          <span>
            with {persona.displayName} · {iv.job.company} · {r.answered} of {r.planned} questions
          </span>
        </div>
      </header>

      {/* The score */}
      <section className={cx("grid items-center gap-6 rounded-[28px] border p-6 shadow-card sm:grid-cols-[auto_1fr] sm:p-7", tone.soft, tone.border)}>
        <div>
          <div className={cx("font-display text-[64px] font-semibold leading-none tracking-tight", tone.ink)}>
            {r.overall}
            <span className="text-[22px] font-medium opacity-60"> / 100</span>
          </div>
          <span className={cx("mt-3 inline-flex items-center gap-1.5 rounded-full border bg-card px-3 py-1 text-[13px] font-semibold", tone.ink, tone.border)}>
            <span className={cx("h-2 w-2 rounded-full", tone.bar)} aria-hidden />
            {level.label}
          </span>
        </div>
        <div>
          <div className="text-lg font-semibold">{headline}</div>
          <p className="mt-1 text-[15px] text-ink-soft">
            {r.followUps + r.hints === 0
              ? "You needed no follow-up question."
              : `The interviewer asked ${plural(r.followUps, "follow-up")}${r.hints ? ` and gave ${plural(r.hints, "hint")}` : ""}. What you say unprompted counts most.`}
            {next && ` ${next.label} starts at ${next.from}.`}
          </p>
          {incomplete && (
            <p className="mt-2 text-[14px] text-ink-soft">
              You answered {r.answered} of {r.planned} questions. The score covers only those, so it is less certain than a full assessment.
            </p>
          )}
        </div>
      </section>

      {/* The three parts */}
      <section>
        <h2 className="text-[22px] font-semibold">Part by part</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          {r.parts.map((p) => {
            const def = PARTS.find((x) => x.part === p.part)!;
            const s = p.score === null ? LEVEL_STYLE[0] : LEVEL_STYLE[levelFor(p.score).style];
            return (
              <Card key={p.part} className={cx("border-t-[5px] p-5", s.top)}>
                <div className="flex items-baseline justify-between gap-2">
                  <Eyebrow>{def.label}</Eyebrow>
                  <span className="text-[12.5px] text-muted">{pct(PART_WEIGHT[p.part])} of the score</span>
                </div>
                <div className={cx("mt-2 font-display text-[34px] font-semibold leading-none", s.ink)}>
                  {p.score === null ? "–" : p.score}
                  <span className="text-[15px] font-medium opacity-60"> / 100</span>
                </div>
                <p className="mt-3 text-[14.5px] text-ink-soft">{p.score === null ? "Not answered, so not counted." : p.summary}</p>
              </Card>
            );
          })}
        </div>
      </section>

      {/* What to work on */}
      {r.weakest.length > 0 && (
        <section>
          <h2 className="text-[22px] font-semibold">Work on these first</h2>
          <p className="mt-1 text-ink-soft">The three habits that cost you the most points, across all your answers.</p>
          <ol className="mt-4 space-y-3">
            {r.weakest.map((w, i) => (
              <li key={w.rule} className="grid grid-cols-[28px_1fr] gap-3 rounded-3xl border border-line bg-card px-5 py-4 shadow-card">
                <span className="mt-0.5 flex h-7 w-7 items-center justify-center rounded-full bg-accent-soft font-mono text-[13px] font-medium text-accent-strong">{i + 1}</span>
                <div className="min-w-0 text-[15px]">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                    <span className="font-semibold">{RULES[w.rule].label}</span>
                    <span className="font-mono text-[12.5px] text-muted">{w.avg.toFixed(1)} / 3 on average</span>
                  </div>
                  <p className="mt-0.5 text-ink-soft">{RULES[w.rule].looksFor}</p>
                  {w.quote && <blockquote className="mt-3 border-l-2 border-line-strong pl-3 italic text-ink-soft">“{w.quote}”</blockquote>}
                  {w.why && (
                    <p className="mt-2">
                      <span className="text-muted">{labelOf(w.itemId)}: </span>
                      {w.why}
                    </p>
                  )}
                </div>
              </li>
            ))}
          </ol>
        </section>
      )}

      {/* Question by question */}
      <section>
        <h2 className="text-[22px] font-semibold">Question by question</h2>
        <p className="mt-1 text-ink-soft">What a good answer contains, and when you said it.</p>
        <div className="mt-4 space-y-3">
          {r.items.map((ir) => {
            const item = items.find((i) => i.id === ir.itemId);
            if (!item) return null;
            const s = LEVEL_STYLE[levelFor(ir.score).style];
            return (
              <details key={ir.itemId} open={ir.itemId === openId} className={cx("group rounded-3xl border border-l-[5px] border-line bg-card shadow-card", s.left)}>
                <summary className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                  <span className="min-w-0">
                    <span className="font-medium">{item.label}</span>
                    <span className="ml-2 text-[13px] text-muted">{PARTS.find((p) => p.part === item.part)?.label}</span>
                  </span>
                  <span className="flex items-center gap-3">
                    <Score score={ir.score} />
                    <span className="text-sm text-muted group-open:hidden">Show</span>
                    <span className="hidden text-sm text-muted group-open:inline">Hide</span>
                  </span>
                </summary>
                <div className="space-y-5 border-t border-line px-5 py-4 text-[15px]">
                  <p className="text-ink-soft">“{item.question}”</p>
                  <div>
                    <Eyebrow>Content · {ir.content.toFixed(1)} / 3</Eyebrow>
                    <ul className="mt-2 space-y-2.5">
                      {item.elements.map((e) => {
                        const got = ir.elements.find((x) => x.id === e.id);
                        return (
                          <li key={e.id} className="grid gap-x-3 gap-y-1 sm:grid-cols-[1fr_auto] sm:items-start">
                            <span>
                              {e.text}
                              {got?.quote && <span className="mt-0.5 block text-[14px] italic text-muted">“{got.quote}”</span>}
                            </span>
                            <RungChip rung={got?.rung ?? -1} />
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                  <div>
                    <Eyebrow>How you said it, first answer · {ir.formAvg.toFixed(1)} / 3</Eyebrow>
                    <ul className="mt-2 space-y-2">
                      {FORM_RULES.filter((rule) => ir.form[rule]).map((rule) => (
                        <li key={rule} className="grid grid-cols-[1fr_auto] gap-x-3">
                          <span>
                            <span className="font-medium">{RULES[rule].label}</span>
                            {ir.form[rule]!.why && <span className="text-ink-soft"> · {ir.form[rule]!.why}</span>}
                          </span>
                          <span className="font-mono text-[13px] text-muted">{ir.form[rule]!.score} / 3</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </details>
            );
          })}
        </div>
      </section>

      {/* The arithmetic, for whoever wants to check it */}
      <details className="group rounded-3xl border border-line bg-card shadow-card">
        <summary className="flex items-center justify-between px-5 py-4">
          <span className="font-medium">How the score is built</span>
          <span className="text-sm text-muted group-open:hidden">Show</span>
          <span className="hidden text-sm text-muted group-open:inline">Hide</span>
        </summary>
        <div className="space-y-3 border-t border-line px-5 py-4 text-[15px] text-ink-soft">
          <p>
            Every question has a list of things a good answer contains, written before the interview. Each one earns {RUNG_POINTS[0]} points if you say it unprompted, {RUNG_POINTS[1]} after a
            follow-up{r.hints > 0 ? `, ${RUNG_POINTS[2]} after a pointed hint,` : ""} and 0 if it never comes.{" "}
            {r.hints > 0
              ? "Everyone gets the same follow-up and the same hint."
              : "Follow-ups are rare: at most one in the technical part and one in the last part, and a “tell me a bit more” after an answer of only a few words. So what you leave out of your first answer mostly stays out."}
          </p>
          <p>
            A question&apos;s score is {pct(CONTENT_SHARE)} content (the average of those points) and {pct(1 - CONTENT_SHARE)} how you said it: six rules, each from 0 to 3, judged on your first answer.
          </p>
          <p>
            The overall score weights the parts: {PARTS.map((p) => `${p.label} ${pct(PART_WEIGHT[p.part])}`).join(", ")}.{" "}
            {ASSESS_LEVELS.map((l, i) => `${l.label}: ${l.from === 0 ? `under ${ASSESS_LEVELS[i - 1].from}` : `${l.from} and up`}`).join(". ")}.
          </p>
          <p>The score comes from an AI reading your transcript against these rules. Treat it as a guide to what to practise, not as a verdict.</p>
        </div>
      </details>

      <TranscriptCard iv={iv} interviewer={persona.displayName.split(" ")[0]} />

      <Card className="flex flex-wrap items-center justify-between gap-4">
        <Rating id={iv.id} initial={iv.rating} />
        <LinkButton href="/">
          Practise again <span aria-hidden>→</span>
        </LinkButton>
      </Card>
    </div>
  );
}
