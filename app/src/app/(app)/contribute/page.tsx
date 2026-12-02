import { PageHeader, Card, Badge } from "@/components/ui";
import { ContributeForm } from "@/components/contribute-form";
import { readDB } from "@/lib/db";
import { fmtMonth } from "@/lib/view";

export default function Contribute() {
  const db = readDB();
  return (
    <div className="mx-auto max-w-3xl space-y-10">
      <PageHeader
        title="Share a real interview"
        description="Tell other candidates what a real interview was like. Names and personal details are removed before anything is published. Each shared interview gives you one free practice interview."
      />
      <ContributeForm />
      {db.experiences.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-serif text-xl">Your shared interviews</h2>
          {db.experiences.map((e) => (
            <Card key={e.id} className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="font-medium">{e.company} · {e.role}</div>
                <div className="text-sm text-muted">{e.roundType} · {fmtMonth(e.month)} · {e.questions.length} questions</div>
              </div>
              <Badge tone={e.status === "published" ? "sage" : "neutral"}>{e.status === "published" ? "Published" : e.status === "in_review" ? "In review" : "Not published"}</Badge>
            </Card>
          ))}
        </section>
      )}
    </div>
  );
}
