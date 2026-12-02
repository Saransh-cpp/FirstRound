import { notFound } from "next/navigation";
import { Avatar, Badge, Card, LinkButton } from "@/components/ui";
import { readDB } from "@/lib/db";
import { companyFor } from "@/lib/ai";
import { FIELDS } from "@/lib/fields";

export default async function InterviewerProfile(props: PageProps<"/interviewers/[id]">) {
  const { id } = await props.params;
  const db = readDB();
  const p = db.personas[id];
  if (!p) notFound();
  const company = companyFor(p.companySlug);
  const sessions = Object.values(db.interviews).filter((iv) => iv.personaId === p.id).length;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Card className="flex flex-wrap items-center gap-6">
        <Avatar name={p.displayName} verified={p.kind === "verified"} size={88} />
        <div className="min-w-0 flex-1">
          <h1 className="font-serif text-3xl">{p.displayName}</h1>
          <div className="text-ink-soft">
            {p.kind === "general" ? "General interviewer" : p.kind === "senior" ? "Senior expert" : `${p.role} · ${p.team}`}
            {company ? ` · ${company.name}` : ""}
          </div>
          <div className="mt-1 text-sm text-muted">
            {[p.location, p.seniority && `${p.seniority} experience`].filter(Boolean).join(" · ")}
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {p.kind === "verified" ? (
              <Badge tone="sage">Verified by {p.verifiedBy ?? "the interviewer"}</Badge>
            ) : (
              <Badge>AI interviewer · not a real person</Badge>
            )}
            {p.fields.slice(0, 3).map((f) => <Badge key={f}>{FIELDS[f].label}</Badge>)}
          </div>
        </div>
      </Card>

      <Card>
        <h2 className="font-serif text-xl">About their interviews</h2>
        <p className="mt-2 text-ink-soft">{p.about}</p>
        <div className="mt-6 grid gap-6 sm:grid-cols-3">
          <div>
            <div className="text-sm text-muted">Style</div>
            <ul className="mt-1 space-y-1 text-[15px]">{p.style.map((s) => <li key={s}>{s}</li>)}</ul>
          </div>
          <div>
            <div className="text-sm text-muted">Tends to ask about</div>
            <ul className="mt-1 space-y-1 text-[15px]">{p.focus.map((s) => <li key={s}>{s}</li>)}</ul>
          </div>
          <div>
            <div className="text-sm text-muted">What tends to land well</div>
            <ul className="mt-1 space-y-1 text-[15px]">{p.impressedBy.map((s) => <li key={s}>{s}</li>)}</ul>
          </div>
        </div>
      </Card>

      {company && (
        <Card>
          <h2 className="font-serif text-xl">Interviewing at {company.name}</h2>
          <ol className="mt-3 space-y-2 text-[15px]">
            {company.process.map((s, i) => (
              <li key={s.stage}>
                <span className="text-muted">{i + 1}.</span> {s.stage} <span className="text-sm text-muted">· {s.detail}</span>
              </li>
            ))}
          </ol>
        </Card>
      )}

      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="text-sm text-muted">
          {p.basedOn}
          {sessions > 0 ? ` · You've practised with ${p.displayName.split(" ")[0]} ${sessions} time${sessions === 1 ? "" : "s"}.` : ""}
        </p>
        <LinkButton href="/practice">Practise with {p.displayName.split(" ")[0]}</LinkButton>
      </div>
    </div>
  );
}
