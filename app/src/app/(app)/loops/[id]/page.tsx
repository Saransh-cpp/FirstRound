import Link from "next/link";
import { notFound } from "next/navigation";
import { Avatar, Badge, Card, PageHeader, SectionTitle } from "@/components/ui";
import { CommitteeButton } from "@/components/committee-button";
import { readDB } from "@/lib/db";
import { READINESS } from "@/lib/view";

const DECISION = {
  advance: { label: "Would advance", tone: "sage" as const },
  borderline: { label: "Borderline", tone: "sand" as const },
  not_yet: { label: "Not yet", tone: "neutral" as const },
};

export default async function LoopPage(props: PageProps<"/loops/[id]">) {
  const { id } = await props.params;
  const db = readDB();
  const loop = db.loops[id];
  if (!loop) notFound();
  const rounds = loop.interviewIds.map((x) => db.interviews[x]);
  const doneCount = rounds.filter((r) => r.report).length;

  return (
    <div className="mx-auto max-w-3xl space-y-10">
      <PageHeader title={loop.title} description={`Every interview round for this role at ${loop.company}, in order. Take them on one day or across several. Online assessments aren't simulated.`} />
      <div className="space-y-3">
        {rounds.map((r, i) => {
          const p = db.personas[r.personaId];
          const href = r.report ? `/interviews/${r.id}/report` : r.status === "live" ? `/interviews/${r.id}/room` : `/invites/${r.id}`;
          return (
            <Link key={r.id} href={href}>
              <Card className="flex items-center gap-4 hover:border-line-strong">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-paper-deep text-sm text-muted">{i + 1}</span>
                <Avatar name={p.displayName} verified={p.kind === "verified"} size={40} />
                <div className="flex-1">
                  <div className="font-medium">{r.round?.label ?? r.job.roundType}</div>
                  <div className="text-sm text-ink-soft">
                    with {p.displayName}
                    {r.round?.minutes ? ` · ${r.round.minutes} min in the real process` : ""}
                  </div>
                </div>
                {r.report ? <Badge tone={READINESS[r.report.readiness].tone}>{READINESS[r.report.readiness].label}</Badge> : <Badge>{i === doneCount ? "Next" : "Later"}</Badge>}
              </Card>
            </Link>
          );
        })}
      </div>

      <section>
        <SectionTitle hint="A practice debrief across all rounds, written like a hiring committee would. Not a real hiring decision.">Committee debrief</SectionTitle>
        {loop.committee ? (
          <Card className="space-y-4">
            <Badge tone={DECISION[loop.committee.decision].tone} className="text-sm">{DECISION[loop.committee.decision].label}</Badge>
            <p className="text-[15px]">{loop.committee.summary}</p>
            <div>
              <div className="text-sm text-muted">Why</div>
              <ul className="mt-1 space-y-1 text-[15px] text-ink-soft">{loop.committee.reasons.map((x) => <li key={x}>· {x}</li>)}</ul>
            </div>
            <div>
              <div className="text-sm text-muted">What would change the outcome</div>
              <ul className="mt-1 space-y-1 text-[15px] text-ink-soft">{loop.committee.whatWouldChange.map((x) => <li key={x}>· {x}</li>)}</ul>
            </div>
          </Card>
        ) : (
          <Card className="flex flex-wrap items-center justify-between gap-4">
            <span className="text-ink-soft">{doneCount === rounds.length ? "All rounds done." : `${doneCount} of ${rounds.length} rounds done. The debrief runs automatically after the last one.`}</span>
            {doneCount > 0 && <CommitteeButton id={loop.id} />}
          </Card>
        )}
      </section>
    </div>
  );
}
