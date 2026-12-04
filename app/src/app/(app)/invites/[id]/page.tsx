import Link from "next/link";
import { notFound } from "next/navigation";
import { Avatar, Badge, Card, SectionTitle } from "@/components/ui";
import { JoinPanel } from "@/components/join-panel";
import { readDB } from "@/lib/db";
import { FIELDS, fieldCompetencies, LENGTH_LABEL, stageTemplate } from "@/lib/fields";
import { companyFor, isSimulated, processFor } from "@/lib/companies";
import { questionsForCompany } from "@/lib/retrieval";
import { backgroundLine, fmtMonth } from "@/lib/view";

export default async function Invite(props: PageProps<"/invites/[id]">) {
  const { id } = await props.params;
  const db = readDB();
  const iv = db.interviews[id];
  if (!iv) notFound();
  const persona = db.personas[iv.personaId];
  const company = companyFor(iv.job.companySlug);
  const stages = iv.plan?.stages ?? stageTemplate(iv.job.field, iv.length, iv.drillCompetency, iv.round?.type);
  const proc = processFor(iv.job);
  const comps = iv.plan?.competencies ?? fieldCompetencies(iv.job.field);
  const recent = company ? questionsForCompany(company.slug).slice(0, 3) : [];
  const loop = iv.loopId ? db.loops[iv.loopId] : undefined;

  return (
    <div className="mx-auto max-w-4xl space-y-10">
      <div>
        <div className="text-sm text-muted">
          {iv.round ? `${iv.round.label} · round ${iv.round.number} of ${iv.round.total}` : loop ? `Round ${(iv.roundIndex ?? 0) + 1} of ${loop.interviewIds.length}` : "Interview invitation"}
          {loop ? " · part of your full-process practice" : ""}
        </div>
        <h1 className="mt-1 font-serif text-[34px] leading-tight">
          {iv.drillCompetency ? `Practice round: ${comps[0]?.label ?? iv.drillCompetency}` : iv.job.title}
        </h1>
        <p className="mt-1 text-ink-soft">
          {iv.job.company}
          {iv.job.location ? ` · ${iv.job.location}` : ""} · {iv.drillCompetency ? "3 questions" : iv.timed ? `Timed, ${iv.durationMin} minutes` : `${LENGTH_LABEL[iv.length]}, untimed`} ·{" "}
          {iv.mode === "coach" ? "Coach mode" : "Exam mode"} · {iv.medium === "voice" ? "Speaking" : "Typing"}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Badge>{FIELDS[iv.job.field].label}</Badge>
          <Badge tone="accent">{iv.models.interviewer}</Badge>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-[1fr_1fr]">
        <Card>
          <div className="text-sm text-muted">Your interviewer</div>
          <div className="mt-3 flex items-center gap-4">
            <Avatar name={persona.displayName} verified={persona.kind === "verified"} size={56} />
            <div>
              <div className="font-medium">
                {persona.displayName}{" "}
                {persona.kind === "verified" ? <Badge tone="sage">Verified twin</Badge> : <Badge>AI interviewer</Badge>}
              </div>
              <div className="text-sm text-ink-soft">{persona.headline}</div>
            </div>
          </div>
          {backgroundLine(persona) && <p className="mt-4 text-[15px] text-ink-soft">{backgroundLine(persona)}</p>}
          {persona.skills.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {persona.skills.slice(0, 5).map((s) => <Badge key={s}>{s}</Badge>)}
            </div>
          )}
          <Link href={`/interviewers/${persona.id}`} className="mt-4 inline-block text-sm text-accent hover:underline">View full profile</Link>
        </Card>

        <Card>
          <div className="text-sm text-muted">What to expect</div>
          <ol className="mt-3 space-y-2">
            {stages.map((s, i) => (
              <li key={s.id} className="flex items-start gap-3 text-[15px]">
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-paper-deep text-xs text-muted">{i + 1}</span>
                <span>
                  {s.label}
                  <span className="block text-sm text-muted">{s.goal}</span>
                </span>
              </li>
            ))}
          </ol>
          <div className="mt-4 text-sm text-muted">Areas that will come up</div>
          <div className="mt-2 flex flex-wrap gap-2">
            {comps.map((c) => <Badge key={c.id}>{c.label}</Badge>)}
          </div>
        </Card>
      </div>

      <Card className="space-y-5">
        <SectionTitle
          hint={
            iv.timed
              ? `This is a timed interview: ${iv.durationMin} minutes once you press Start in the room, with no pausing. Joining the room doesn't use anything; the interview is used only when you start the clock.`
              : "This interview is untimed. You can pause, ask for a question again, or switch to typing at any point."
          }
        >
          Before you start
        </SectionTitle>
        <JoinPanel id={iv.id} initialStatus={iv.status} medium={iv.medium} naturalVoice={db.profile.settings.naturalVoice} language={db.profile.language} />
      </Card>

      {company && (
        <section>
          <SectionTitle hint={proc.role ? `Based on ${proc.role.reports} reports · updated ${fmtMonth(proc.role.updated)}` : undefined}>
            Preparing for {company.name}
          </SectionTitle>
          <div className="grid gap-6 md:grid-cols-2">
            <Card>
              <div className="text-sm text-muted">{proc.role ? `Their process for ${proc.role.title}` : "The usual process for this field"}</div>
              <ol className="mt-2 space-y-2 text-[15px]">
                {proc.rounds.map((r, i) => {
                  const current = iv.round?.id === r.id;
                  return (
                    <li key={r.id} className={current ? "rounded-lg bg-accent-soft/60 px-2 py-1 -mx-2" : ""}>
                      <span className={isSimulated(r) ? "" : "text-ink-soft"}>
                        {i + 1}. {r.label}
                      </span>
                      {current && <span className="ml-2 text-sm text-accent-strong">This practice</span>}
                      {!isSimulated(r) && <span className="ml-2 text-sm text-muted">Online assessment, not simulated</span>}
                      <span className="block text-sm text-muted">{r.detail}</span>
                    </li>
                  );
                })}
              </ol>
            </Card>
            <Card>
              <div className="text-sm text-muted">Recently asked</div>
              <ul className="mt-2 space-y-3 text-[15px]">
                {recent.map((q) => (
                  <li key={q.id}>
                    {q.text}
                    <span className="block text-xs text-muted">{fmtMonth(q.askedOn)} · {q.source}</span>
                  </li>
                ))}
              </ul>
              <Link href={`/companies/${company.slug}${proc.role ? `?role=${proc.role.id}` : ""}`} className="mt-3 inline-block text-sm text-accent hover:underline">Company guide</Link>
            </Card>
          </div>
        </section>
      )}
    </div>
  );
}
