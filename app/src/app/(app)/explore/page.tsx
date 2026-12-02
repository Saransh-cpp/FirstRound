import Link from "next/link";
import { Badge, Card, PageHeader, SectionTitle } from "@/components/ui";
import { SponsorCard } from "@/components/sponsor";
import { COMPANIES } from "@/lib/seed";
import { FIELDS } from "@/lib/fields";
import { MODELS } from "@/lib/models";
import { FIELD_IDS } from "@/lib/types";
import { readDB } from "@/lib/db";
import { showAds } from "@/lib/entitlements";
import { fmtMonth } from "@/lib/view";

export default function Explore() {
  const db = readDB();
  return (
    <div className="space-y-14">
      <PageHeader title="Explore" description="Fields, companies and their interview processes." />

      <section>
        <SectionTitle hint="Each field has its own interviewer model, rubric and question bank.">Fields</SectionTitle>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {FIELD_IDS.map((f) => {
            const m = MODELS.find((x) => x.name === `fr-${f}-interviewer`)!;
            return (
              <Card key={f} className="flex flex-col">
                <div className="font-medium">{FIELDS[f].label}</div>
                <p className="mt-1 flex-1 text-sm text-ink-soft">{FIELDS[f].blurb}</p>
                <div className="mt-3 flex items-center justify-between">
                  <span className="text-xs text-muted">{m.name}</span>
                  {m.lab.status === "beta" && <Badge>Beta</Badge>}
                </div>
              </Card>
            );
          })}
        </div>
      </section>

      <section>
        <SectionTitle hint="Built from recent, dated interview reports shared by candidates.">Company guides</SectionTitle>
        <div className="grid gap-4 md:grid-cols-2">
          {COMPANIES.map((c) => (
            <Link key={c.slug} href={`/companies/${c.slug}`}>
              <Card className="h-full transition-colors hover:border-line-strong">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="font-medium">{c.name}</div>
                    <div className="text-sm text-ink-soft">{c.industry} · {c.location}</div>
                  </div>
                  <span className="text-xs text-muted">Updated {fmtMonth(c.updated)}</span>
                </div>
                <div className="mt-3 text-sm text-muted">{c.process.map((p) => p.stage).join(" → ")}</div>
              </Card>
            </Link>
          ))}
        </div>
      </section>

      {showAds(db) && <SponsorCard />}
    </div>
  );
}
