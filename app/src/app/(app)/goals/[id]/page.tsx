import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge, Card, Level, LinkButton, SectionTitle } from "@/components/ui";
import { GoalStatus, LinkInterviews } from "@/components/goal-actions";
import { readDB } from "@/lib/db";
import { goalProgress } from "@/lib/goals";
import { FIELDS } from "@/lib/fields";
import { fmtDate, READINESS } from "@/lib/view";

export default async function GoalPage(props: PageProps<"/goals/[id]">) {
  const { id } = await props.params;
  const db = readDB();
  const g = db.goals[id];
  if (!g) notFound();
  const pr = goalProgress(db, g);
  const unlinked = Object.values(db.interviews)
    .filter((iv) => iv.report && !iv.goalId && !iv.drillCompetency)
    .map((iv) => ({ id: iv.id, label: `${iv.job.title} · ${iv.job.company} · ${fmtDate(iv.endedAt ?? iv.createdAt)}` }));

  return (
    <div className="mx-auto max-w-4xl space-y-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-sm text-muted">Goal{g.status !== "active" ? ` · ${g.status === "achieved" ? "achieved" : "archived"}` : ""}</div>
          <h1 className="mt-1 font-serif text-[34px] leading-tight">{g.title}</h1>
          <p className="mt-1 text-ink-soft">
            {[g.role, g.company, g.field ? FIELDS[g.field].label : ""].filter(Boolean).join(" · ")}
            {g.targetDate ? ` · target ${fmtDate(g.targetDate)}` : ""}
          </p>
        </div>
        <GoalStatus id={g.id} status={g.status} />
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        <Card className="md:col-span-2">
          <div className="text-sm text-muted">Progress</div>
          <div className="mt-1 font-serif text-3xl">
            {pr.done.length} <span className="text-xl text-muted">of {g.targetInterviews} interviews</span>
          </div>
          <div className="mt-3 h-2 rounded-full bg-line">
            <div className="h-2 rounded-full bg-sage" style={{ width: `${pr.pct}%` }} />
          </div>
          <div className="mt-3 flex flex-wrap gap-x-6 text-sm text-muted">
            <span>{pr.drills} practice round{pr.drills === 1 ? "" : "s"}</span>
            {pr.daysLeft !== null && <span>{pr.daysLeft >= 0 ? `${pr.daysLeft} days to go` : "Target date has passed"}</span>}
          </div>
        </Card>
        <Card>
          <div className="text-sm text-muted">Readiness over time</div>
          {pr.trend.length === 0 ? (
            <p className="mt-2 text-[15px] text-ink-soft">Appears after your first interview for this goal.</p>
          ) : (
            <div className="mt-3 flex h-20 items-end gap-1.5" aria-label="Average level per interview">
              {pr.trend.map((t) => (
                <Link key={t.id} href={`/interviews/${t.id}/report`} className="max-w-8 flex-1" title={fmtDate(t.date)}>
                  <div className="rounded-t bg-sage/70 hover:bg-sage" style={{ height: `${Math.max(8, (t.avg / 3) * 80)}px` }} />
                </Link>
              ))}
            </div>
          )}
          {pr.latest && (
            <div className="mt-3">
              <Badge tone={READINESS[pr.latest.readiness].tone}>{READINESS[pr.latest.readiness].label}</Badge>
            </div>
          )}
        </Card>
      </div>

      {pr.latest && (
        <section className="grid gap-6 md:grid-cols-2">
          <Card>
            <SectionTitle hint="From your latest interview for this goal.">Where you are</SectionTitle>
            <div className="space-y-3">
              {pr.latest.competencies.map((c) => (
                <div key={c.id} className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-[15px]">{c.label}</span>
                  <Level level={c.level} />
                </div>
              ))}
            </div>
          </Card>
          <Card>
            <SectionTitle>Practise next</SectionTitle>
            {pr.focus.length === 0 ? (
              <p className="text-[15px] text-ink-soft">Nothing urgent. Try a timed interview or a tougher interviewer.</p>
            ) : (
              <ul className="space-y-3">
                {pr.focus.map((c) => (
                  <li key={c.id} className="flex items-center justify-between gap-3">
                    <span className="text-[15px]">{c.label}</span>
                    <Link href={`/practice?drill=${c.id}&from=${pr.done[pr.done.length - 1].id}`} className="text-sm text-accent hover:underline">
                      Practise · 5 min
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </section>
      )}

      <section>
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <SectionTitle>Interviews for this goal</SectionTitle>
          <div className="flex flex-wrap gap-2">
            <LinkInterviews goalId={g.id} options={unlinked} />
            <LinkButton href={`/practice?goal=${g.id}`}>Add an interview</LinkButton>
          </div>
        </div>
        {pr.linked.length === 0 ? (
          <Card className="text-[15px] text-ink-soft">No interviews yet. Add one to start tracking progress.</Card>
        ) : (
          <Card className="divide-y divide-line p-0">
            {[...pr.linked].reverse().map((iv) => (
              <Link
                key={iv.id}
                href={iv.report ? `/interviews/${iv.id}/report` : `/invites/${iv.id}`}
                className="flex items-center justify-between gap-4 px-6 py-4 hover:bg-paper"
              >
                <div className="min-w-0">
                  <div className="truncate">{iv.job.title}</div>
                  <div className="text-sm text-muted">
                    with {db.personas[iv.personaId]?.displayName} · {fmtDate(iv.endedAt ?? iv.createdAt)}
                  </div>
                </div>
                {iv.report ? (
                  <Badge tone={READINESS[iv.report.readiness].tone}>{READINESS[iv.report.readiness].label}</Badge>
                ) : (
                  <Badge>Not taken yet</Badge>
                )}
              </Link>
            ))}
          </Card>
        )}
      </section>
    </div>
  );
}
