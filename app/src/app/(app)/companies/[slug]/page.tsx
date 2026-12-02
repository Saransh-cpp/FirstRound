import Link from "next/link";
import { notFound } from "next/navigation";
import { Avatar, Badge, Card, LinkButton, PageHeader, SectionTitle } from "@/components/ui";
import { SponsorCard } from "@/components/sponsor";
import { COMPANIES } from "@/lib/seed";
import { readDB } from "@/lib/db";
import { showAds } from "@/lib/entitlements";
import { questionsForCompany } from "@/lib/retrieval";
import { fmtMonth } from "@/lib/view";

export default async function CompanyGuide(props: PageProps<"/companies/[slug]">) {
  const { slug } = await props.params;
  const c = COMPANIES.find((x) => x.slug === slug);
  if (!c) notFound();
  const db = readDB();
  const people = Object.values(db.personas).filter((p) => p.companySlug === slug);
  const questions = questionsForCompany(slug);
  const community = db.experiences.filter((e) => e.status === "published" && e.company.toLowerCase().includes(c.name.split(" ")[0].toLowerCase()));

  return (
    <div className="space-y-12">
      <PageHeader title={c.name} description={`${c.industry} · ${c.location}. ${c.about}`}>
        <LinkButton href={`/practice?company=${c.slug}`}>Practise for {c.name.split(" ")[0]}</LinkButton>
      </PageHeader>
      <p className="-mt-6 text-sm text-muted">
        Based on {c.reports + community.length} interview reports · updated {fmtMonth(c.updated)}
      </p>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <SectionTitle>Process</SectionTitle>
          <ol className="space-y-3">
            {c.process.map((p, i) => (
              <li key={p.stage} className="flex gap-3">
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-paper-deep text-xs text-muted">{i + 1}</span>
                <span>
                  {p.stage}
                  <span className="block text-sm text-muted">{p.detail}</span>
                </span>
              </li>
            ))}
          </ol>
        </Card>
        <Card>
          <SectionTitle>What comes up</SectionTitle>
          <div className="space-y-3">
            {c.topics.map((t) => (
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
      </div>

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

      {people.length > 0 && (
        <section>
          <SectionTitle>Interviewers you can practise with</SectionTitle>
          <div className="grid gap-4 md:grid-cols-2">
            {people.map((p) => (
              <Link key={p.id} href={`/interviewers/${p.id}`}>
                <Card className="flex items-center gap-4 hover:border-line-strong">
                  <Avatar name={p.displayName} verified={p.kind === "verified"} />
                  <div>
                    <div className="font-medium">
                      {p.displayName} {p.kind === "verified" && <Badge tone="sage">Verified twin</Badge>}
                    </div>
                    <div className="text-sm text-ink-soft">{p.role} · {p.team}</div>
                  </div>
                </Card>
              </Link>
            ))}
          </div>
        </section>
      )}

      {showAds(db) && <SponsorCard />}
    </div>
  );
}
