import { Badge, Card, PageHeader, SectionTitle } from "@/components/ui";
import { SponsorCard } from "@/components/sponsor";
import { GuideSearch, type GuideEntry } from "@/components/guide-search";
import { allGuides, isSimulated } from "@/lib/companies";
import { FIELDS } from "@/lib/fields";
import { MODELS } from "@/lib/models";
import { FIELD_IDS } from "@/lib/types";
import { readDB } from "@/lib/db";
import { showAds } from "@/lib/entitlements";
import { fmtMonth, LEVEL_LABEL } from "@/lib/view";

export default async function Explore(props: PageProps<"/explore">) {
  const sp = await props.searchParams;
  const db = readDB();
  const entries: GuideEntry[] = allGuides()
    .sort((a, b) => b.role.updated.localeCompare(a.role.updated) || b.role.reports - a.role.reports)
    .map(({ key, company, role }) => ({
      key,
      href: `/companies/${company.slug}?role=${role.id}`,
      title: role.title,
      team: role.team,
      level: LEVEL_LABEL[role.level],
      company: company.name,
      industry: company.industry,
      location: role.location ?? company.location,
      field: role.field,
      fieldLabel: FIELDS[role.field].label,
      rounds: role.rounds.map((r) => ({ label: r.label, simulated: isSimulated(r) })),
      reports: role.reports,
      updated: fmtMonth(role.updated),
    }));

  return (
    <div className="space-y-14">
      <PageHeader title="Explore" description="Company guides for exact roles, and the fields we interview for." />

      <section>
        <SectionTitle hint="Each guide covers one role and its full hiring process, built from recent, dated reports shared by candidates.">
          Company guides
        </SectionTitle>
        <GuideSearch entries={entries} initialQuery={typeof sp.q === "string" ? sp.q : ""} />
      </section>

      <section>
        <SectionTitle hint="Each field has its own interviewer model, rubric and question bank.">Fields</SectionTitle>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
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

      {showAds(db) && <SponsorCard />}
    </div>
  );
}
