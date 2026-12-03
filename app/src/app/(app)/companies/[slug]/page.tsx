import Link from "next/link";
import { notFound } from "next/navigation";
import { Avatar, Badge, Card, LinkButton, PageHeader, SectionTitle } from "@/components/ui";
import { SponsorCard } from "@/components/sponsor";
import { companyFor, isSimulated } from "@/lib/companies";
import { FIELDS } from "@/lib/fields";
import { readDB } from "@/lib/db";
import { showAds } from "@/lib/entitlements";
import { questionsForCompany } from "@/lib/retrieval";
import { fmtMonth, LEVEL_LABEL } from "@/lib/view";

export default async function CompanyGuide(props: PageProps<"/companies/[slug]">) {
  const { slug } = await props.params;
  const sp = await props.searchParams;
  const c = companyFor(slug);
  if (!c) notFound();
  const role = c.roles.find((x) => x.id === sp.role) ?? c.roles[0];
  const db = readDB();
  const people = Object.values(db.personas).filter((p) => p.companySlug === slug);
  const questions = questionsForCompany(slug).filter((q) => q.field === role.field || q.field === "behavioural");
  const community = db.experiences.filter((e) => e.status === "published" && e.company.toLowerCase().includes(c.name.split(" ")[0].toLowerCase()));
  const practise = `/practice?company=${c.slug}&role=${role.id}`;

  return (
    <div className="space-y-12">
      <PageHeader title={c.name} description={`${c.industry} · ${c.location}. ${c.about}`} />

      {c.roles.length > 1 && (
        <nav aria-label="Roles" className="-mt-4 flex flex-wrap gap-2">
          {c.roles.map((x) => (
            <Link
              key={x.id}
              href={`/companies/${c.slug}?role=${x.id}`}
              aria-current={x.id === role.id ? "page" : undefined}
              className={`rounded-full border px-3.5 py-1.5 text-sm transition-colors ${
                x.id === role.id ? "border-accent bg-accent-soft text-accent-strong" : "border-line-strong bg-card text-ink-soft hover:border-ink-soft"
              }`}
            >
              {x.title}
            </Link>
          ))}
        </nav>
      )}

      <section className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-serif text-[26px] leading-tight">{role.title}</h2>
            <p className="mt-1 text-ink-soft">
              {role.team} · {LEVEL_LABEL[role.level]} · {role.location ?? c.location}
            </p>
            <p className="mt-1 text-sm text-muted">
              Based on {role.reports + community.length} interview reports · updated {fmtMonth(role.updated)}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Badge tone="accent">fr-{role.field}-interviewer</Badge>
            <LinkButton href={practise}>Practise this role</LinkButton>
          </div>
        </div>
        <p className="max-w-2xl text-[15px] text-ink-soft">{role.summary}</p>

        <Card>
          <SectionTitle hint="Pick any interview round to practise it on its own. Online assessments are listed so you know they're coming; Firstround doesn't simulate them.">
            Hiring process
          </SectionTitle>
          <ol className="divide-y divide-line">
            {role.rounds.map((r, i) => {
              const live = isSimulated(r);
              return (
                <li key={r.id} className="flex flex-wrap items-start gap-x-4 gap-y-2 py-4 first:pt-0 last:pb-0">
                  <span
                    className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs ${
                      live ? "bg-paper-deep text-ink-soft" : "border border-dashed border-line-strong text-muted"
                    }`}
                  >
                    {i + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className={live ? "font-medium" : "text-ink-soft"}>
                      {r.label}
                      {r.minutes ? <span className="ml-2 text-sm font-normal text-muted">{r.minutes} min</span> : null}
                    </div>
                    <div className="text-sm text-ink-soft">{r.detail}</div>
                    {r.with && <div className="text-sm text-muted">With {r.with.charAt(0).toLowerCase() + r.with.slice(1)}</div>}
                  </div>
                  {live ? (
                    <Link href={`${practise}&round=${r.id}`} className="shrink-0 text-sm text-accent hover:underline">
                      Practise this round
                    </Link>
                  ) : (
                    <Badge className="shrink-0">Not simulated</Badge>
                  )}
                </li>
              );
            })}
          </ol>
        </Card>

        <div className="grid gap-6 md:grid-cols-2">
          <Card>
            <SectionTitle>What comes up</SectionTitle>
            <div className="space-y-3">
              {role.topics.map((t) => (
                <div key={t.name}>
                  <div className="flex justify-between text-[15px]">
                    <span>{t.name}</span>
                    <span className="text-muted">{Math.round(t.share * 100)}%</span>
                  </div>
                  <div className="mt-1 h-1.5 rounded-full bg-line">
                    <div className="h-1.5 rounded-full bg-sage" style={{ width: `${t.share * 100}%` }} />
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-5 text-sm text-muted">They value</div>
            <div className="mt-1 flex flex-wrap gap-2">{c.values.map((v) => <Badge key={v}>{v}</Badge>)}</div>
          </Card>
          <Card>
            <SectionTitle>What they look for</SectionTitle>
            <ul className="space-y-2 text-[15px] text-ink-soft">
              {role.requirements.map((x) => <li key={x}>· {x}</li>)}
            </ul>
            <div className="mt-5 text-sm text-muted">Field</div>
            <div className="mt-1 text-[15px]">{FIELDS[role.field].label}</div>
          </Card>
        </div>
      </section>

      {(questions.length > 0 || community.length > 0) && (
        <section>
          <SectionTitle hint="Paraphrased from candidate reports.">Recently asked</SectionTitle>
          <Card className="divide-y divide-line p-0">
            {questions.map((q) => (
              <div key={q.id} className="flex flex-wrap items-center justify-between gap-3 px-6 py-3">
                <span className="text-[15px]">{q.text}</span>
                <span className="text-xs text-muted">{fmtMonth(q.askedOn)}</span>
              </div>
            ))}
            {community.flatMap((e) =>
              e.questions.map((q, i) => (
                <div key={`${e.id}-${i}`} className="flex flex-wrap items-center justify-between gap-3 px-6 py-3">
                  <span className="text-[15px]">{q}</span>
                  <span className="text-xs text-muted">{fmtMonth(e.month)} · shared by you</span>
                </div>
              )),
            )}
          </Card>
        </section>
      )}

      {people.length > 0 && (
        <section>
          <SectionTitle>Interviewers you can practise with</SectionTitle>
          <div className="grid gap-4 md:grid-cols-2">
            {people.map((p) => {
              const runs = c.roles.flatMap((x) => x.rounds.filter((r) => r.interviewer === p.id).map((r) => r.label));
              return (
                <Link key={p.id} href={`/interviewers/${p.id}`}>
                  <Card className="flex h-full items-center gap-4 hover:border-line-strong">
                    <Avatar name={p.displayName} verified={p.kind === "verified"} />
                    <div>
                      <div className="font-medium">
                        {p.displayName} {p.kind === "verified" && <Badge tone="sage">Verified twin</Badge>}
                      </div>
                      <div className="text-sm text-ink-soft">{p.headline}</div>
                      {runs.length > 0 && <div className="text-sm text-muted">Runs: {[...new Set(runs)].join(", ")}</div>}
                    </div>
                  </Card>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {showAds(db) && <SponsorCard />}
    </div>
  );
}
