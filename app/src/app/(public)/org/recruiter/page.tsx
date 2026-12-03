import Link from "next/link";
import { Avatar, Badge, Card, PageHeader, SectionTitle } from "@/components/ui";
import { TwinForm } from "@/components/twin-form";
import { readDB } from "@/lib/db";
import { COMPANIES } from "@/lib/companies";

export default function Recruiter() {
  const db = readDB();
  const twins = Object.values(db.personas).filter((p) => p.kind === "verified");
  const sessions = (id: string) => Object.values(db.interviews).filter((iv) => iv.personaId === id).length;
  return (
    <div className="space-y-12">
      <PageHeader
        title="Verified interviewer twins"
        description="Interviewers can create an AI twin of their own interview style so candidates can practise before the real conversation. You decide what it says and can unpublish it at any time."
      />
      <div className="grid gap-8 lg:grid-cols-[1.2fr_1fr]">
        <TwinForm companies={COMPANIES.map((c) => ({ slug: c.slug, name: c.name }))} />
        <section>
          <SectionTitle hint="Candidates' individual results are never shared with you. You see practice volume and common gaps only.">Published twins</SectionTitle>
          <div className="space-y-3">
            {twins.map((t) => (
              <Link key={t.id} href={`/interviewers/${t.id}`}>
                <Card className="flex items-center gap-4 hover:border-line-strong">
                  <Avatar name={t.displayName} verified />
                  <div className="flex-1">
                    <div className="font-medium">{t.displayName}</div>
                    <div className="text-sm text-ink-soft">{t.role} · {t.verifiedBy}</div>
                  </div>
                  <Badge>{sessions(t.id)} sessions</Badge>
                </Card>
              </Link>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
