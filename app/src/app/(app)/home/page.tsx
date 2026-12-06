import Link from "next/link";
import { Avatar, Badge, Card, Level, LinkButton, SectionTitle } from "@/components/ui";
import { HomeCustomize } from "@/components/home-customize";
import { SponsorCard } from "@/components/sponsor";
import { profileReady, readDB } from "@/lib/db";
import { needsPlan, planStatus, showAds } from "@/lib/entitlements";
import { ChoosePlan } from "@/components/choose-plan";
import { goalProgress, practiceNextStats, practiceOptions } from "@/lib/goals";
import { daysUntil, fmtDate, greeting, READINESS, sessionsThisWeek } from "@/lib/view";
import { FIELDS, fieldCompetencies } from "@/lib/fields";

export default function Home() {
  const db = readDB();
  const home = db.profile.home;
  const all = Object.values(db.interviews).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const upcoming = all.filter((iv) => (iv.status === "planning" || iv.status === "ready" || (iv.status === "live" && !iv.startedAt)) && !iv.loopId);
  const done = all.filter((iv) => iv.status === "done" && iv.report);
  const week = sessionsThisWeek(all);
  const latest = done[0];
  const until = daysUntil(db.profile.realInterviewDate);
  const loops = Object.values(db.loops).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const goals = Object.values(db.goals).filter((g) => g.status === "active").sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const ready = profileReady(db);
  const next = practiceNextStats(db);
  const suggested = latest?.report?.competencies.filter((c) => c.level <= 1 && !home.practiceNext.includes(c.id)).slice(0, 3) ?? [];

  return (
    <div className="space-y-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-[34px]">
            {greeting()}
            {db.profile.name ? `, ${db.profile.name}` : ""}
          </h1>
          <p className="mt-1 text-ink-soft">
            {until !== null && until >= 0
              ? `Your interview is in ${until} day${until === 1 ? "" : "s"}. A short session today is plenty.`
              : "Pick up where you left off, or start something new."}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <HomeCustomize home={home} options={practiceOptions(db)} />
          <LinkButton href={ready ? "/practice" : "/onboarding"}>Start a practice interview</LinkButton>
        </div>
      </div>

      {needsPlan(db) && <ChoosePlan />}

      {!ready && (
        <Card className="flex flex-wrap items-center justify-between gap-4 border-accent-soft">
          <div>
            <div className="font-medium">Before your first interview</div>
            <ul className="mt-2 space-y-1 text-[15px]">
              <li className={db.profile.cv ? "text-sage" : "text-ink-soft"}>{db.profile.cv ? "✓" : "○"} Your CV</li>
              <li className={db.profile.background ? "text-sage" : "text-ink-soft"}>{db.profile.background ? "✓" : "○"} Your background (LinkedIn or a short summary)</li>
            </ul>
          </div>
          <LinkButton href="/onboarding">Complete your profile</LinkButton>
        </Card>
      )}

      {home.cards.goals && (
        <section>
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <SectionTitle hint="Progress updates automatically as you add interviews.">Goals</SectionTitle>
            <Link href="/goals/new" className="text-sm text-accent hover:underline">New goal</Link>
          </div>
          {goals.length === 0 ? (
            <Card className="text-[15px] text-ink-soft">
              Set a goal, for example <span className="text-ink">&ldquo;Get an internship at Jump&rdquo;</span>, then add interviews to it and see your progress.{" "}
              <Link href="/goals/new" className="text-accent hover:underline">Set a goal</Link>
            </Card>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {goals.map((g) => {
                const pr = goalProgress(db, g);
                return (
                  <Link key={g.id} href={`/goals/${g.id}`}>
                    <Card className="h-full transition-colors hover:border-line-strong">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="font-medium">{g.title}</div>
                          <div className="text-sm text-ink-soft">{[g.role, g.company].filter(Boolean).join(" · ")}</div>
                        </div>
                        {pr.latest && <Badge tone={READINESS[pr.latest.readiness].tone}>{READINESS[pr.latest.readiness].label}</Badge>}
                      </div>
                      <div className="mt-4 h-1.5 rounded-full bg-line">
                        <div className="h-1.5 rounded-full bg-sage" style={{ width: `${pr.pct}%` }} />
                      </div>
                      <div className="mt-2 flex justify-between text-sm text-muted">
                        <span>
                          {pr.done.length} of {g.targetInterviews} interviews
                        </span>
                        {pr.daysLeft !== null && <span>{pr.daysLeft >= 0 ? `${pr.daysLeft} days left` : "Date passed"}</span>}
                      </div>
                    </Card>
                  </Link>
                );
              })}
            </div>
          )}
        </section>
      )}

      {(home.cards.week || home.cards.next) && (
        <div className="grid gap-6 md:grid-cols-3">
          {home.cards.week && (
            <Card>
              <div className="text-sm text-muted">This week</div>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {Array.from({ length: home.weeklyTarget }, (_, i) => (
                  <span key={i} className={`h-3 w-3 rounded-full ${i < week.sessions ? "bg-sage" : "bg-line"}`} />
                ))}
              </div>
              <div className="mt-2 text-ink-soft">
                {Math.min(week.sessions, home.weeklyTarget)} of {home.weeklyTarget} interviews
                {week.sessions > home.weeklyTarget ? ` (+${week.sessions - home.weeklyTarget})` : ""}
              </div>
              <div className="mt-3 text-sm text-muted">
                {planStatus(db)} ·{" "}
                <Link href="/pricing" className="text-accent hover:underline">Plans</Link>
              </div>
            </Card>
          )}
          {home.cards.next && (
            <Card className={home.cards.week ? "md:col-span-2" : "md:col-span-3"}>
              <div className="text-sm text-muted">Practise next</div>
              {next.length === 0 && suggested.length === 0 && (
                <p className="mt-2 text-[15px] text-ink-soft">Choose areas to work on with Customize, or do an interview and we&apos;ll suggest some.</p>
              )}
              <ul className="mt-2 space-y-3">
                {next.map((n) => (
                  <li key={n.id} className="flex flex-wrap items-center justify-between gap-3">
                    <span className="text-[15px]">{n.label}</span>
                    <span className="flex items-center gap-4">
                      {n.level !== null ? <Level level={n.level} /> : <span className="text-sm text-muted">Not practised yet</span>}
                      <span className="text-sm text-muted">{n.sessions} session{n.sessions === 1 ? "" : "s"}</span>
                      <Link href={n.drillFrom ? `/practice?drill=${n.id}&from=${n.drillFrom}` : `/practice?focus=${n.id}`} className="text-sm text-accent hover:underline">
                        Practise
                      </Link>
                    </span>
                  </li>
                ))}
                {suggested.map((c) => (
                  <li key={c.id} className="flex flex-wrap items-center justify-between gap-3">
                    <span className="text-[15px]">
                      {c.label} <span className="text-sm text-muted">· suggested from your last interview</span>
                    </span>
                    <Link href={`/practice?drill=${c.id}&from=${latest!.id}`} className="text-sm text-accent hover:underline">Practise · 5 min</Link>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      )}

      {upcoming.length > 0 && (
        <section>
          <SectionTitle>Ready when you are</SectionTitle>
          <div className="grid gap-4 md:grid-cols-2">
            {upcoming.map((iv) => {
              const p = db.personas[iv.personaId];
              return (
                <Link key={iv.id} href={`/invites/${iv.id}`}>
                  <Card className="flex items-center gap-4 transition-colors hover:border-line-strong">
                    <Avatar name={p.displayName} verified={p.kind === "verified"} />
                    <div className="min-w-0">
                      <div className="truncate font-medium">{iv.drillCompetency ? `Practice: ${fieldCompetencies(iv.job.field).find((c) => c.id === iv.drillCompetency)?.label ?? iv.drillCompetency.replace(/_/g, " ")}` : iv.job.title}</div>
                      <div className="truncate text-sm text-ink-soft">
                        {iv.round ? `${iv.round.label} · ` : ""}with {p.displayName} · {iv.job.company}
                        {iv.goalId && db.goals[iv.goalId] ? ` · ${db.goals[iv.goalId].title}` : ""}
                      </div>
                    </div>
                  </Card>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {loops.length > 0 && (
        <section>
          <SectionTitle>Full interview loops</SectionTitle>
          <div className="grid gap-4 md:grid-cols-2">
            {loops.map((l) => (
              <Link key={l.id} href={`/loops/${l.id}`}>
                <Card className="hover:border-line-strong">
                  <div className="font-medium">{l.title}</div>
                  <div className="text-sm text-ink-soft">
                    {l.company} · {l.interviewIds.filter((x) => db.interviews[x]?.report).length} of {l.interviewIds.length} rounds done
                  </div>
                </Card>
              </Link>
            ))}
          </div>
        </section>
      )}

      {home.cards.recent && latest?.report && (
        <section>
          <SectionTitle>Latest feedback</SectionTitle>
          <Card>
            <div className="text-sm text-muted">
              {fmtDate(latest.endedAt ?? latest.createdAt)} · {latest.round ? `${latest.round.label}, ` : ""}
              {latest.job.title}
            </div>
            <p className="mt-2 text-[15px] text-ink-soft">{latest.report.summary}</p>
            <Link href={`/interviews/${latest.id}/report`} className="mt-3 inline-block text-sm text-accent hover:underline">Open feedback</Link>
          </Card>
        </section>
      )}

      {home.cards.past && done.length > 0 && (
        <section>
          <SectionTitle>Past interviews</SectionTitle>
          <Card className="divide-y divide-line p-0">
            {done.slice(0, 6).map((iv) => (
              <Link key={iv.id} href={`/interviews/${iv.id}/report`} className="flex items-center justify-between gap-4 px-6 py-4 hover:bg-paper">
                <div className="min-w-0">
                  <div className="truncate">{iv.drillCompetency ? `Practice: ${fieldCompetencies(iv.job.field).find((c) => c.id === iv.drillCompetency)?.label ?? iv.drillCompetency.replace(/_/g, " ")}` : iv.job.title}</div>
                  <div className="text-sm text-muted">
                    {iv.round ? iv.round.label : FIELDS[iv.job.field].label} · {iv.job.company} · {fmtDate(iv.endedAt ?? iv.createdAt)}
                  </div>
                </div>
                <Badge tone={READINESS[iv.report!.readiness].tone}>{READINESS[iv.report!.readiness].label}</Badge>
              </Link>
            ))}
          </Card>
        </section>
      )}

      {all.length === 0 && ready && (
        <Card className="text-center">
          <p className="text-ink-soft">You haven&apos;t practised yet. Your first interview takes about ten minutes.</p>
          <LinkButton href="/practice" className="mt-4">Set up an interview</LinkButton>
        </Card>
      )}

      {showAds(db) && <SponsorCard />}
    </div>
  );
}
