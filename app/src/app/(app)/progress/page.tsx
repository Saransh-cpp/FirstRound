import Link from "next/link";
import { Badge, Card, Level, LinkButton, PageHeader, SectionTitle } from "@/components/ui";
import { Radar } from "@/components/radar";
import { readDB } from "@/lib/db";
import { FIELDS } from "@/lib/fields";
import { fmtDate, READINESS } from "@/lib/view";
import type { FieldId, Interview } from "@/lib/types";

export default function Progress() {
  const db = readDB();
  const done = Object.values(db.interviews)
    .filter((iv) => iv.report && !iv.drillCompetency)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const byField = new Map<FieldId, Interview[]>();
  for (const iv of done) byField.set(iv.job.field, [...(byField.get(iv.job.field) ?? []), iv]);
  const drills = Object.values(db.interviews).filter((iv) => iv.drillCompetency && iv.report).length;

  return (
    <div className="space-y-12">
      <PageHeader title="Progress" description="How your answers have developed over time. Levels come from what you said in each interview." />
      <div className="grid gap-6 sm:grid-cols-3">
        <Card>
          <div className="text-sm text-muted">Interviews</div>
          <div className="font-serif text-3xl">{done.length}</div>
        </Card>
        <Card>
          <div className="text-sm text-muted">Practice rounds</div>
          <div className="font-serif text-3xl">{drills}</div>
        </Card>
        <Card>
          <div className="text-sm text-muted">Shared interview reports</div>
          <div className="font-serif text-3xl">{db.experiences.length}</div>
        </Card>
      </div>

      {done.length === 0 && (
        <Card className="text-center">
          <p className="text-ink-soft">Your progress appears here after your first interview.</p>
          <LinkButton href="/practice" className="mt-4">Set up an interview</LinkButton>
        </Card>
      )}

      {[...byField.entries()].map(([field, ivs]) => {
        const latest = ivs[ivs.length - 1].report!;
        const first = ivs[0].report!;
        const axes = latest.competencies.map((c) => c.label);
        const latestVals = latest.competencies.map((c) => c.level);
        const firstVals = latest.competencies.map((c) => first.competencies.find((x) => x.id === c.id)?.level ?? 0);
        return (
          <section key={field}>
            <SectionTitle hint={`${ivs.length} interview${ivs.length === 1 ? "" : "s"}`}>{FIELDS[field].label}</SectionTitle>
            <div className="grid gap-6 md:grid-cols-[320px_1fr]">
              <Card className="flex flex-col items-center">
                <Radar axes={axes} latest={latestVals} first={ivs.length > 1 ? firstVals : undefined} />
                <div className="mt-2 flex gap-4 text-xs text-muted">
                  <span><span className="mr-1 inline-block h-2 w-3 rounded-sm bg-sage/60" />Latest</span>
                  {ivs.length > 1 && <span><span className="mr-1 inline-block h-0 w-3 border-t border-dashed border-line-strong align-middle" />First</span>}
                </div>
              </Card>
              <Card className="space-y-3">
                {latest.competencies.map((c) => (
                  <div key={c.id} className="flex flex-wrap items-center justify-between gap-3">
                    <span className="text-[15px]">{c.label}</span>
                    <Level level={c.level} />
                  </div>
                ))}
              </Card>
            </div>
            <Card className="mt-4 divide-y divide-line p-0">
              {[...ivs].reverse().map((iv) => (
                <Link key={iv.id} href={`/interviews/${iv.id}/report`} className="flex items-center justify-between px-6 py-3 hover:bg-paper">
                  <span className="text-[15px]">{iv.job.title} · {fmtDate(iv.endedAt ?? iv.createdAt)}</span>
                  <Badge tone={READINESS[iv.report!.readiness].tone}>{READINESS[iv.report!.readiness].label}</Badge>
                </Link>
              ))}
            </Card>
          </section>
        );
      })}
    </div>
  );
}
