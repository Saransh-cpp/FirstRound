import Link from "next/link";
import { redirect } from "next/navigation";
import { Avatar, Badge, Card, LinkButton, SectionTitle } from "@/components/ui";
import { readDB } from "@/lib/db";
import { showAds, subscriptionActive, trialDaysLeft } from "@/lib/entitlements";
import { daysUntil, fmtDate, greeting, READINESS, sessionsThisWeek } from "@/lib/view";
import { FIELDS } from "@/lib/fields";
import { SponsorCard } from "@/components/sponsor";

export default function Home() {
  const db = readDB();
  if (!db.profile.onboarded) redirect("/onboarding");
  const all = Object.values(db.interviews).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const upcoming = all.filter((iv) => (iv.status === "planning" || iv.status === "ready") && !iv.loopId);
  const done = all.filter((iv) => iv.status === "done" && iv.report);
  const week = sessionsThisWeek(all);
  const latest = done[0];
  const until = daysUntil(db.profile.realInterviewDate);
  const trial = trialDaysLeft(db);
  const loops = Object.values(db.loops).sort((a, b) => b.createdAt.localeCompare(a.createdAt));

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
        <LinkButton href="/practice">Start a practice interview</LinkButton>
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        <Card className="md:col-span-2">
          <div className="text-sm text-muted">This week</div>
          <div className="mt-2 flex items-center gap-3">
            {[0, 1, 2].map((i) => (
              <span key={i} className={`h-3 w-3 rounded-full ${i < week.sessions ? "bg-sage" : "bg-line"}`} />
            ))}
            <span className="text-ink-soft">
              {week.sessions} of 3 sessions{week.days > 1 ? ` on ${week.days} days` : ""}
            </span>
          </div>
          <p className="mt-3 text-sm text-muted">Short, regular sessions help more than long ones.</p>
        </Card>
        <Card>
          <div className="text-sm text-muted">Your plan</div>
          <div className="mt-1 font-medium">
            {subscriptionActive(db) ? (trial !== null ? `Pro trial · ${trial} days left` : db.profile.plan === "proplus" ? "Pro+" : "Pro") : "Free"}
          </div>
          <Link href="/pricing" className="mt-2 inline-block text-sm text-accent hover:underline">See plans</Link>
        </Card>
      </div>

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
                      <div className="truncate font-medium">{iv.drillCompetency ? `Practice: ${iv.drillCompetency.replace(/_/g, " ")}` : iv.job.title}</div>
                      <div className="truncate text-sm text-ink-soft">with {p.displayName} · {iv.job.company}</div>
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

      {latest?.report && (
        <section className="grid gap-6 md:grid-cols-2">
          <Card>
            <div className="text-sm text-muted">Latest feedback · {fmtDate(latest.endedAt ?? latest.createdAt)}</div>
            <div className="mt-1 font-medium">{latest.job.title}</div>
            <p className="mt-2 text-[15px] text-ink-soft">{latest.report.summary}</p>
            <Link href={`/interviews/${latest.id}/report`} className="mt-3 inline-block text-sm text-accent hover:underline">Open feedback</Link>
          </Card>
          <Card>
            <div className="text-sm text-muted">Focus next</div>
            <ul className="mt-2 space-y-3">
              {latest.report.competencies
                .filter((c) => c.level <= 1)
                .slice(0, 3)
                .map((c) => (
                  <li key={c.id} className="flex items-center justify-between gap-3">
                    <span className="text-[15px]">{c.label}</span>
                    <Link
                      href={`/practice?drill=${c.id}&from=${latest.id}`}
                      className="shrink-0 text-sm text-accent hover:underline"
                    >
                      Practise · 5 min
                    </Link>
                  </li>
                ))}
              {latest.report.competencies.every((c) => c.level > 1) && <li className="text-[15px] text-ink-soft">Nothing urgent. Try a harder interviewer next.</li>}
            </ul>
          </Card>
        </section>
      )}

      {done.length > 0 && (
        <section>
          <SectionTitle>Past interviews</SectionTitle>
          <Card className="divide-y divide-line p-0">
            {done.slice(0, 6).map((iv) => (
              <Link key={iv.id} href={`/interviews/${iv.id}/report`} className="flex items-center justify-between gap-4 px-6 py-4 hover:bg-paper">
                <div className="min-w-0">
                  <div className="truncate">{iv.drillCompetency ? `Practice: ${iv.drillCompetency.replace(/_/g, " ")}` : iv.job.title}</div>
                  <div className="text-sm text-muted">
                    {FIELDS[iv.job.field].label} · {iv.job.company} · {fmtDate(iv.endedAt ?? iv.createdAt)}
                  </div>
                </div>
                <Badge tone={READINESS[iv.report!.readiness].tone}>{READINESS[iv.report!.readiness].label}</Badge>
              </Link>
            ))}
          </Card>
        </section>
      )}

      {all.length === 0 && (
        <Card className="text-center">
          <p className="text-ink-soft">You haven&apos;t practised yet. Your first interview takes about ten minutes.</p>
          <LinkButton href="/practice" className="mt-4">Set up an interview</LinkButton>
        </Card>
      )}

      {showAds(db) && <SponsorCard />}
    </div>
  );
}
