import { notFound, redirect } from "next/navigation";
import { Avatar, Card, cx, Eyebrow, LinkButton } from "@/components/ui";
import { LEVEL_STYLE, LevelBar, LevelLabel, LevelLegend, ReadinessPill } from "@/components/grade-ui";
import { Rating, ReportWaiter } from "@/components/report-bits";
import { GuestGate } from "@/components/guest-gate";
import { AssessReport } from "@/components/assess-report";
import { TranscriptCard } from "@/components/transcript-card";
import { userDB } from "@/lib/accounts";
import { exerciseFor, pickAreas, pickReason } from "@/lib/exercises";
import { areaTrends, changeSummary, clampLevel, earlierComparable, finishedInterviews, LEVELS, READINESS_LEVEL, scoreOf, type AreaTrend } from "@/lib/grade";
import { fmtDate } from "@/lib/view";

const when = (iv: { endedAt?: string; createdAt: string }) => iv.endedAt ?? iv.createdAt;

function Delta({ delta }: { delta: number | null }) {
  if (delta === null) return <span className="font-mono text-[12.5px] text-muted">baseline</span>;
  if (delta === 0) return <span className="font-mono text-[12.5px] text-muted">= same</span>;
  const up = delta > 0;
  return (
    <span className={cx("inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[12.5px] font-medium", up ? "bg-l3-soft text-l3-ink" : "bg-l1-soft text-l1-ink")}>
      <span aria-hidden>{up ? "▲" : "▼"}</span>
      {up ? "+" : "−"}
      {Math.abs(delta)}
      <span className="sr-only">{up ? " up" : " down"} since last time</span>
    </span>
  );
}

export default async function FeedbackPage(props: PageProps<"/interviews/[id]/report">) {
  const { id } = await props.params;
  const { db, account } = await userDB();
  const iv = db.interviews[id];
  if (!iv) notFound();
  if (iv.status === "planning" || iv.status === "ready" || iv.status === "live") redirect(`/interviews/${id}/room`);
  const persona = db.personas[iv.personaId];
  const r = iv.report;
  const ar = iv.assess?.result;
  const assessment = iv.kind === "assessment";
  if (!r && !ar) {
    if (iv.reportError) {
      return (
        <div className="mx-auto max-w-md py-24 text-center">
          <h1 className="text-[28px] font-semibold">Your interview is saved</h1>
          <p className="mt-2 text-ink-soft">{iv.reportError}</p>
          <LinkButton href="/" className="mt-6">
            Back to start
          </LinkButton>
        </div>
      );
    }
    return <ReportWaiter id={id} assessment={assessment} />;
  }
  // A guest's feedback is ready but stays behind the sign-up form, blurred, until they create an account (or sign in to theirs).
  const gated = (view: React.ReactNode) =>
    account.guest ? (
      <GuestGate id={id} name={db.profile.name} assessment={!!ar}>
        {view}
      </GuestGate>
    ) : (
      view
    );

  const all = Object.values(db.interviews);
  if (ar) return gated(<AssessReport iv={iv} result={ar} persona={persona} earlier={all.filter((x) => x.assess?.result && when(x) < when(iv)).sort((a, b) => when(a).localeCompare(when(b)))} />);
  if (!r) notFound();
  const practice = !!iv.drillCompetency;
  const score = scoreOf(r);
  const tone = LEVEL_STYLE[READINESS_LEVEL[score.readiness]];
  const answers = iv.turns.filter((t) => t.speaker === "candidate").length;

  // Like-for-like history: earlier interviews graded on the same areas.
  const earlier = practice ? [] : earlierComparable(all, iv);
  const prev = earlier[earlier.length - 1];
  const prevScore = prev ? scoreOf(prev.report!) : null;
  let trends: AreaTrend[] = areaTrends(r, earlier);
  // A practice round has one area: compare it with that area in the last full interview.
  const lastFull = practice ? finishedInterviews(all).filter((x) => when(x) < when(iv)).pop() : undefined;
  if (practice && lastFull) {
    trends = trends.map((t) => {
      const before = lastFull.report!.competencies.find((c) => c.id === t.id);
      return before ? { ...t, delta: t.level - clampLevel(before.level), past: [clampLevel(before.level), t.level] } : t;
    });
  }
  const bars = practice ? [] : [...earlier.slice(-5), iv].map((x) => ({ id: x.id, date: fmtDate(when(x)), ...scoreOf(x.report!) }));
  const number = practice ? 0 : finishedInterviews(all).findIndex((x) => x.id === iv.id) + 1;
  const diff = prevScore ? score.total - prevScore.total : null;
  const headline = practice
    ? trends[0]?.delta == null
      ? "A short round on one area."
      : trends[0].delta > 0
        ? `Up from ${LEVELS[trends[0].past[0]].label} in your last interview.`
        : trends[0].delta < 0
          ? `Down from ${LEVELS[trends[0].past[0]].label} in your last interview.`
          : `Same level as in your last interview: ${LEVELS[trends[0].level].label}.`
    : diff === null
      ? "This is your baseline."
      : diff > 0
        ? `Up ${diff} point${diff === 1 ? "" : "s"} since ${fmtDate(when(prev!))}.`
        : diff < 0
          ? `Down ${-diff} point${diff === -1 ? "" : "s"} since ${fmtDate(when(prev!))}.`
          : `Same total as on ${fmtDate(when(prev!))}.`;
  const sub = practice ? r.summary : diff === null ? "Next time you will see here what changed, area by area." : changeSummary(trends);

  const work = pickAreas(trends, practice ? 1 : 2).map((t) => ({
    trend: t,
    exercise: exerciseFor(t.id, t.level, r.competencies.find((c) => c.id === t.id)?.drillQuestion),
  }));
  // Open the explanation of the area that most needs work.
  const openId = [...trends].sort((a, b) => a.level - b.level)[0]?.id;

  return gated(
    <div className="animate-fade-in space-y-10">
      <header>
        <Eyebrow>
          {practice ? "Practice round" : `Interview ${number}`} · {fmtDate(when(iv))}
        </Eyebrow>
        <h1 className="mt-2 text-[34px] font-semibold leading-tight">{practice ? `Practice round: ${r.competencies[0]?.label ?? ""}` : iv.job.title}</h1>
        <div className="mt-3 flex flex-wrap items-center gap-2.5 text-ink-soft">
          <Avatar name={persona.displayName} size={26} />
          <span>
            with {persona.displayName} · {iv.job.company} · {answers} answer{answers === 1 ? "" : "s"}
          </span>
        </div>
      </header>

      {/* The grade, and how it moved */}
      <section className={cx("grid items-center gap-6 rounded-[28px] border p-6 shadow-card sm:grid-cols-[auto_1fr_auto] sm:p-7", tone.soft, tone.border)}>
        <div>
          <div className={cx("font-display text-[64px] font-semibold leading-none tracking-tight", tone.ink)}>
            {score.total}
            <span className="text-[22px] font-medium opacity-60"> / {score.max}</span>
          </div>
          <ReadinessPill readiness={score.readiness} className="mt-3 bg-card" />
        </div>
        <div>
          <div className="text-lg font-semibold">{headline}</div>
          <p className="mt-1 text-[15px] text-ink-soft">{sub}</p>
        </div>
        {bars.length > 1 && (
          <figure className="justify-self-start sm:justify-self-end" aria-label={`Total score over ${bars.length} interviews: ${bars.map((b) => `${b.total} of ${b.max}`).join(", ")}`}>
            <div className="flex h-24 items-end gap-2">
              {bars.map((b, i) => (
                <div key={b.id} className="flex h-full w-8 flex-col items-center justify-end gap-1">
                  <span className="font-mono text-[11.5px] text-ink-soft">{b.total}</span>
                  <span
                    className={cx("w-full animate-grow-y rounded-t-md", LEVEL_STYLE[READINESS_LEVEL[b.readiness]].bar, b.id === iv.id && "ring-2 ring-ink ring-offset-2 ring-offset-transparent")}
                    style={{ height: `${Math.max(6, (b.total / b.max) * 72)}px`, animationDelay: `${i * 90}ms` }}
                  />
                </div>
              ))}
            </div>
            <figcaption className="mt-2 flex gap-2 font-mono text-[10.5px] text-muted">
              {bars.map((b) => (
                <span key={b.id} className="w-8 text-center leading-tight">
                  {b.date}
                </span>
              ))}
            </figcaption>
          </figure>
        )}
      </section>

      {!practice && <p className="-mt-4 text-[17px] leading-relaxed">{r.summary}</p>}

      {/* Area by area */}
      <section>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="text-[22px] font-semibold">Area by area</h2>
          <LevelLegend />
        </div>
        <ul className="mt-4 overflow-hidden rounded-3xl border border-line bg-card shadow-card">
          {trends.map((t) => (
            <li key={t.id} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2 border-t border-line px-5 py-4 first:border-t-0 sm:grid-cols-[minmax(0,1.2fr)_auto_minmax(0,1fr)_auto_auto]">
              <span className="font-medium">{t.label}</span>
              <LevelBar level={t.level} />
              <LevelLabel level={t.level} className="text-[15px]" />
              <Delta delta={t.delta} />
              {t.past.length > 1 && (
                <span className="flex gap-1" title={`Last ${t.past.length}: ${t.past.map((l) => LEVELS[l].label).join(", ")}`}>
                  {t.past.map((l, i) => (
                    <span key={i} className={cx("h-3 w-3 rounded-[3px]", LEVEL_STYLE[l].bar, i === t.past.length - 1 && "ring-2 ring-ink/70 ring-offset-1")} aria-hidden />
                  ))}
                </span>
              )}
            </li>
          ))}
        </ul>
        {trends.some((t) => t.past.length > 1) && (
          <p className="mt-2 text-[13px] text-muted">
            The squares show {practice ? "your last interview and this round" : `your last ${Math.max(...trends.map((t) => t.past.length))} interviews`}, oldest first.
          </p>
        )}
      </section>

      {/* Why each grade */}
      <section>
        <h2 className="text-[22px] font-semibold">Why this grade</h2>
        <div className="mt-4 space-y-3">
          {r.competencies.map((c) => {
            const level = clampLevel(c.level);
            const s = LEVEL_STYLE[level];
            const next = LEVELS[level + 1];
            return (
              <details key={c.id} open={c.id === openId} className={cx("group rounded-3xl border border-l-[5px] border-line bg-card shadow-card", s.left)}>
                <summary className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                  <span className="font-medium">{c.label}</span>
                  <span className="flex items-center gap-3">
                    <LevelLabel level={level} className="text-[14.5px]" />
                    <span className="text-sm text-muted group-open:hidden">Show</span>
                    <span className="hidden text-sm text-muted group-open:inline">Hide</span>
                  </span>
                </summary>
                <div className="space-y-4 border-t border-line px-5 py-4 text-[15px]">
                  {c.evidence.slice(0, 2).map((e, k) => (
                    <blockquote key={k} className="border-l-2 border-line-strong pl-3 italic text-ink-soft">
                      “{e.quote}”
                    </blockquote>
                  ))}
                  <p className={cx("rounded-2xl px-4 py-3 text-[14.5px]", s.soft, s.ink)}>
                    <span className="font-semibold">{LEVELS[level].label} means: </span>
                    {LEVELS[level].means}
                    {next && (
                      <>
                        {" "}
                        <span className="font-semibold">{next.label} needs: </span>
                        {next.means.charAt(0).toLowerCase() + next.means.slice(1)}
                      </>
                    )}
                  </p>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <Eyebrow>Went well</Eyebrow>
                      <p className="mt-1">{c.wentWell}</p>
                    </div>
                    <div>
                      <Eyebrow>To improve</Eyebrow>
                      <p className="mt-1">{c.toImprove}</p>
                    </div>
                  </div>
                  {c.strongerAnswer && (
                    <div>
                      <Eyebrow>A stronger answer</Eyebrow>
                      <p className="mt-1 rounded-2xl bg-paper px-4 py-3 text-ink-soft">{c.strongerAnswer}</p>
                    </div>
                  )}
                </div>
              </details>
            );
          })}
        </div>
      </section>

      {/* Exercises */}
      {work.length > 0 && (
        <section>
          <h2 className="text-[22px] font-semibold">Work on it</h2>
          <p className="mt-1 text-ink-soft">
            {work.length === 1 ? "One exercise" : "Two exercises"} for {work.map((w) => w.trend.label).join(" and ")}. Do them out loud.
          </p>
          <div className={cx("mt-4 grid gap-4", work.length > 1 && "sm:grid-cols-2")}>
            {work.map(({ trend, exercise }) => {
              const s = LEVEL_STYLE[trend.level];
              return (
                <Card key={trend.id} className={cx("flex flex-col border-t-[5px]", s.top)}>
                  <div className="flex items-center justify-between gap-3">
                    <Eyebrow className={s.ink}>{trend.label}</Eyebrow>
                    <span className="text-[12.5px] text-muted">{pickReason(trend, trends)}</span>
                  </div>
                  <h3 className="mt-2 text-lg font-semibold">{exercise.title}</h3>
                  <ol className="mt-3 flex-1 space-y-2 text-[15px] text-ink-soft">
                    {exercise.steps.map((step, i) => (
                      <li key={i} className="grid grid-cols-[22px_1fr] gap-2">
                        <span className={cx("mt-0.5 flex h-5 w-5 items-center justify-center rounded-full font-mono text-[11px] font-medium", s.soft, s.ink)}>{i + 1}</span>
                        {step}
                      </li>
                    ))}
                  </ol>
                </Card>
              );
            })}
          </div>
        </section>
      )}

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
