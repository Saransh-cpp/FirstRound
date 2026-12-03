import Link from "next/link";
import { notFound } from "next/navigation";
import { Avatar, Badge, Card, LinkButton } from "@/components/ui";
import { readDB } from "@/lib/db";
import { companyFor, processLine } from "@/lib/companies";

function OrgMark({ name }: { name: string }) {
  return (
    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-paper-deep font-serif text-ink-soft" aria-hidden>
      {(name || "?").slice(0, 1).toUpperCase()}
    </span>
  );
}

export default async function InterviewerProfile(props: PageProps<"/interviewers/[id]">) {
  const { id } = await props.params;
  const db = readDB();
  const p = db.personas[id];
  if (!p) notFound();
  const company = companyFor(p.companySlug);
  const sessions = Object.values(db.interviews).filter((iv) => iv.personaId === p.id).length;
  const first = p.displayName.split(" ")[0];
  // Rounds this interviewer usually runs, with the exact role.
  const runs = (company?.roles ?? []).flatMap((role) => role.rounds.filter((r) => r.interviewer === p.id).map((r) => ({ role, r })));
  const practise = runs[0] ? `/practice?company=${company!.slug}&role=${runs[0].role.id}&round=${runs[0].r.id}` : "/practice";

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Card className="flex flex-wrap items-center gap-6">
        <Avatar name={p.displayName} verified={p.kind === "verified"} size={88} />
        <div className="min-w-0 flex-1">
          <h1 className="font-serif text-3xl">{p.displayName}</h1>
          <div className="text-ink-soft">{p.headline}</div>
          <div className="mt-1 text-sm text-muted">
            {[p.location, p.seniority && `${p.seniority} experience`].filter(Boolean).join(" · ")}
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {p.kind === "verified" ? <Badge tone="sage">Verified by {p.verifiedBy ?? "the interviewer"}</Badge> : <Badge>AI interviewer · not a real person</Badge>}
          </div>
        </div>
      </Card>

      {p.about && (
        <Card>
          <h2 className="font-serif text-xl">About</h2>
          <p className="mt-2 text-ink-soft">{p.about}</p>
        </Card>
      )}

      {p.experience.length > 0 && (
        <Card>
          <h2 className="font-serif text-xl">Experience</h2>
          <ul className="mt-4 divide-y divide-line">
            {p.experience.map((e, i) => (
              <li key={i} className="flex gap-4 py-4 first:pt-0 last:pb-0">
                <OrgMark name={e.org} />
                <div>
                  <div className="font-medium">{e.title}</div>
                  <div className="text-[15px] text-ink-soft">{e.org}</div>
                  {e.period && <div className="text-sm text-muted">{e.period}</div>}
                  {e.detail && <p className="mt-1 text-[15px] text-ink-soft">{e.detail}</p>}
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {p.education.length > 0 && (
        <Card>
          <h2 className="font-serif text-xl">Education</h2>
          <ul className="mt-4 divide-y divide-line">
            {p.education.map((e, i) => (
              <li key={i} className="flex gap-4 py-4 first:pt-0 last:pb-0">
                <OrgMark name={e.school} />
                <div>
                  <div className="font-medium">{e.school}</div>
                  <div className="text-[15px] text-ink-soft">{e.degree}</div>
                  {e.period && <div className="text-sm text-muted">{e.period}</div>}
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {(p.skills.length > 0 || p.languages.length > 0) && (
        <Card className="grid gap-6 sm:grid-cols-2">
          {p.skills.length > 0 && (
            <div>
              <h2 className="font-serif text-xl">Skills</h2>
              <div className="mt-3 flex flex-wrap gap-2">{p.skills.map((s) => <Badge key={s}>{s}</Badge>)}</div>
            </div>
          )}
          {p.languages.length > 0 && (
            <div>
              <h2 className="font-serif text-xl">Languages</h2>
              <div className="mt-3 text-[15px] text-ink-soft">{p.languages.join(" · ")}</div>
            </div>
          )}
        </Card>
      )}

      {company && runs.length > 0 && (
        <Card>
          <h2 className="font-serif text-xl">Rounds {first} runs at {company.name}</h2>
          <ul className="mt-3 divide-y divide-line">
            {runs.map(({ role, r }) => (
              <li key={role.id + r.id} className="flex flex-wrap items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
                <div>
                  <div className="text-[15px]">
                    {r.label} <span className="text-muted">· {role.title}</span>
                  </div>
                  <div className="text-sm text-muted">{r.detail}</div>
                </div>
                <Link href={`/practice?company=${company.slug}&role=${role.id}&round=${r.id}`} className="text-sm text-accent hover:underline">
                  Practise this round
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {company && runs.length === 0 && (
        <Card>
          <h2 className="font-serif text-xl">Roles at {company.name}</h2>
          <ul className="mt-3 space-y-2 text-[15px]">
            {company.roles.map((role) => (
              <li key={role.id}>
                <Link href={`/companies/${company.slug}?role=${role.id}`} className="text-accent hover:underline">{role.title}</Link>
                <span className="block text-sm text-muted">{processLine(role.rounds)}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="text-sm text-muted">
          {p.basedOn}
          {sessions > 0 ? ` · You've practised with ${first} ${sessions} time${sessions === 1 ? "" : "s"}.` : ""}
        </p>
        <LinkButton href={practise}>Practise with {first}</LinkButton>
      </div>
    </div>
  );
}
