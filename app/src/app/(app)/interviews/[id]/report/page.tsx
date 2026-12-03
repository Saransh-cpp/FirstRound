import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Avatar, Badge, Card, Level, LinkButton, SectionTitle } from "@/components/ui";
import { FollowupVote, Rating, ReportWaiter } from "@/components/report-bits";
import { readDB } from "@/lib/db";
import { FIELDS } from "@/lib/fields";
import { fmtDate, READINESS } from "@/lib/view";

export default async function ReportPage(props: PageProps<"/interviews/[id]/report">) {
  const { id } = await props.params;
  const db = readDB();
  const iv = db.interviews[id];
  if (!iv) notFound();
  if (iv.status === "planning" || iv.status === "ready") redirect(`/invites/${id}`);
  if (iv.status === "live") redirect(`/interviews/${id}/room`);
  const persona = db.personas[iv.personaId];
  const r = iv.report;
  if (!r) {
    if (iv.reportError) {
      return (
        <div className="mx-auto max-w-md py-20 text-center">
          <div className="font-serif text-2xl">Your interview is saved</div>
          <p className="mt-2 text-ink-soft">{iv.reportError}</p>
        </div>
      );
    }
    return <ReportWaiter id={id} />;
  }
  const ready = READINESS[r.readiness];
  const loop = iv.loopId ? db.loops[iv.loopId] : undefined;
  const cand = iv.turns.filter((t) => t.speaker === "candidate");

  return (
    <div className="mx-auto max-w-4xl space-y-10">
      <div>
        <div className="text-sm text-muted">
          {iv.round ? `${iv.round.label} · ` : ""}Interview complete · {fmtDate(iv.endedAt ?? iv.createdAt)}
        </div>
        <h1 className="mt-1 font-serif text-[34px] leading-tight">
          {iv.drillCompetency ? `Practice round: ${r.competencies[0]?.label ?? ""}` : iv.job.title}
        </h1>
        <div className="mt-2 flex flex-wrap items-center gap-3 text-ink-soft">
          <Avatar name={persona.displayName} size={28} verified={persona.kind === "verified"} />
          <span>
            with {persona.displayName} · {iv.job.company} · {cand.length} answers
          </span>
          <Badge>{FIELDS[iv.job.field].label}</Badge>
        </div>
      </div>

      <Card className="space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <Badge tone={ready.tone} className="text-sm">{ready.label}</Badge>
          <span className="text-sm text-muted">{ready.text}</span>
        </div>
        <p className="text-lg leading-relaxed">{r.summary}</p>
      </Card>

      <div className="grid gap-6 md:grid-cols-2">
        <Card className="border-sage-soft">
          <div className="font-medium text-sage">What went well</div>
          <ul className="mt-3 space-y-2 text-[15px]">
            {r.strengths.map((s) => <li key={s}>{s}</li>)}
          </ul>
        </Card>
        <Card className="border-sand-soft">
          <div className="font-medium text-sand">Focus next</div>
          <ul className="mt-3 space-y-2 text-[15px]">
            {r.focusNext.map((s) => <li key={s}>{s}</li>)}
          </ul>
        </Card>
      </div>

      <section>
        <SectionTitle hint="Each level is based on what you said. 'Not shown yet' means it didn't come up, not that you can't do it.">
          Area by area
        </SectionTitle>
        <div className="space-y-4">
          {r.competencies.map((c) => (
            <Card key={c.id}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="font-medium">{c.label}</div>
                <Level level={c.level} />
              </div>
              {c.evidence.length > 0 && (
                <div className="mt-3 space-y-2">
                  {c.evidence.slice(0, 2).map((e, k) => (
                    <blockquote key={k} className="border-l-2 border-line-strong pl-3 text-[15px] italic text-ink-soft">
                      &ldquo;{e.quote}&rdquo;
                    </blockquote>
                  ))}
                </div>
              )}
              <div className="mt-3 grid gap-3 text-[15px] sm:grid-cols-2">
                <div>
                  <div className="text-sm text-muted">Went well</div>
                  {c.wentWell}
                </div>
                <div>
                  <div className="text-sm text-muted">To improve</div>
                  {c.toImprove}
                </div>
              </div>
              <details className="mt-3">
                <summary className="text-sm text-accent">See a stronger answer</summary>
                <p className="mt-2 rounded-xl bg-paper p-3 text-[15px] text-ink-soft">{c.strongerAnswer}</p>
              </details>
              <div className="mt-3">
                <Link href={`/practice?drill=${c.id}&from=${iv.id}`} className="text-sm text-accent hover:underline">
                  Practise this · about 5 minutes
                </Link>
              </div>
            </Card>
          ))}
        </div>
      </section>

      <Card>
        <details>
          <summary className="flex items-center justify-between">
            <span className="font-medium">Delivery</span>
            <span className="text-sm text-muted">Show</span>
          </summary>
          <div className="mt-4 grid gap-4 sm:grid-cols-4">
            <div>
              <div className="text-sm text-muted">Pace</div>
              <div className="text-lg">{r.delivery.wordsPerMinute ? `${r.delivery.wordsPerMinute} words/min` : "–"}</div>
            </div>
            <div>
              <div className="text-sm text-muted">Filler words</div>
              <div className="text-lg">{r.delivery.fillersPerMinute !== null ? `${r.delivery.fillersPerMinute}/min` : "–"}</div>
            </div>
            <div>
              <div className="text-sm text-muted">You spoke</div>
              <div className="text-lg">{Math.round(r.delivery.talkShare * 100)}% of the time</div>
            </div>
            <div>
              <div className="text-sm text-muted">Average answer</div>
              <div className="text-lg">{r.delivery.averageAnswerWords} words</div>
            </div>
          </div>
          <p className="mt-3 text-xs text-muted">Approximate. Speech recognition often drops filler words. Around 120–160 words per minute is comfortable to follow.</p>
        </details>
      </Card>

      <Card>
        <details>
          <summary className="flex items-center justify-between">
            <span className="font-medium">Transcript</span>
            <span className="text-sm text-muted">Show</span>
          </summary>
          <div className="mt-4 space-y-4">
            {iv.turns.map((t) => (
              <div key={t.id} className="text-[15px]">
                <span className={t.speaker === "interviewer" ? "font-medium" : "font-medium text-accent-strong"}>
                  {t.speaker === "interviewer" ? persona.displayName.split(" ")[0] : "You"}
                </span>
                {t.speaker === "interviewer" && t.text.includes("?") && (
                  <FollowupVote id={iv.id} turnId={t.id} initial={iv.followupRatings[t.id]} />
                )}
                <p className="mt-1 text-ink-soft">{t.text}</p>
              </div>
            ))}
          </div>
        </details>
      </Card>

      <section>
        <SectionTitle>Next steps</SectionTitle>
        <ol className="space-y-2 text-[15px]">
          {r.nextSteps.map((s, i) => (
            <li key={s}>
              <span className="text-muted">{i + 1}.</span> {s}
            </li>
          ))}
        </ol>
      </section>

      <Card className="flex flex-wrap items-center justify-between gap-4">
        <Rating id={iv.id} initial={iv.rating} />
        <div className="flex gap-2">
          {loop && <LinkButton variant="secondary" href={`/loops/${loop.id}`}>Back to the loop</LinkButton>}
          <LinkButton href="/practice">Practise again</LinkButton>
        </div>
      </Card>
    </div>
  );
}
