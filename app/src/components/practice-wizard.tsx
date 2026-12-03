"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Avatar, Badge, Button, Card, Chip, Choice, Input, Label, Notice, Select, Textarea } from "./ui";
import { backgroundLine } from "@/lib/view";
import { FIELDS, fieldCompetencies, LENGTH_LABEL, LENGTH_MINUTES } from "@/lib/fields";
import { isSimulated, lengthForRound, pickInterviewer, processFor, roundField } from "@/lib/companies";
import { FIELD_IDS, type Difficulty, type FieldId, type Job, type Length, type Medium, type Mode, type Persona, type Round } from "@/lib/types";

const STEP_LABELS = ["The job", "The round", "Your interviewer", "Format"];
/** Round id for "the whole process". */
const ALL = "all";

const lc = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

export interface WizardStart {
  text: string;
  company?: string;
  role?: string;
  /** "company/role" when the job comes from a company guide. */
  guideKey?: string;
  job?: Job;
  personas?: Persona[];
  roundId?: string;
}

function Num({ n, muted }: { n: number; muted?: boolean }) {
  return (
    <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs ${muted ? "border border-dashed border-line-strong text-muted" : "bg-paper-deep text-ink-soft"}`}>
      {n}
    </span>
  );
}

export function PracticeWizard({
  start,
  examples,
  canLoop,
  paid,
  freeLeft,
  goals,
  initialGoalId,
  initialFocus,
}: {
  start: WizardStart;
  examples: { key: string; label: string; text: string; company: string; role: string }[];
  goals: { id: string; title: string }[];
  initialGoalId?: string;
  initialFocus: string[];
  canLoop: boolean;
  paid: boolean;
  freeLeft: number;
}) {
  const router = useRouter();
  // A round picked before the wizard opened (e.g. "Practise this round" on a company guide).
  const [initial] = useState(() => {
    if (!start.job || !start.roundId) return undefined;
    const r = processFor(start.job).rounds.find((x) => x.id === start.roundId && isSimulated(x));
    return r ? { round: r, personaId: pickInterviewer(r, start.personas ?? [], roundField(r, start.job.field)) } : undefined;
  });
  const [step, setStep] = useState(start.job ? 1 : 0);
  const [text, setText] = useState(start.text);
  const [company, setCompany] = useState(start.job?.company ?? start.company ?? "");
  const [role, setRole] = useState(start.job?.title ?? start.role ?? "");
  const [interviewerText, setInterviewerText] = useState("");
  // The interviewer modelled on what the candidate told us, and the text it was built from.
  const [custom, setCustom] = useState<{ persona: Persona; from: string } | null>(null);
  const [note, setNote] = useState("");
  const [guideKey, setGuideKey] = useState(start.guideKey ?? "");
  const [job, setJob] = useState<Job | null>(start.job ?? null);
  const [personas, setPersonas] = useState<Persona[]>(start.personas ?? []);
  const [roundId, setRoundId] = useState(initial?.round.id ?? "");
  const [personaId, setPersonaId] = useState(initial?.personaId ?? "");
  const [profileText, setProfileText] = useState("");
  const [showTwin, setShowTwin] = useState(false);
  const [mode, setMode] = useState<Mode>("coach");
  const [length, setLength] = useState<Length>(paid ? lengthForRound(initial?.round) : "short");
  const [difficulty, setDifficulty] = useState<Difficulty>("realistic");
  const [medium, setMedium] = useState<Medium>("voice");
  const [focus, setFocus] = useState<string[]>(initialFocus.length ? initialFocus : (initial?.round.focus ?? []));
  const [goalId, setGoalId] = useState(initialGoalId ?? "");
  const [timed, setTimed] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  const proc = job ? processFor(job) : null;
  const rounds = proc?.rounds ?? [];
  const interviewRounds = rounds.filter(isSimulated);
  const round = rounds.find((r) => r.id === roundId);
  const loop = roundId === ALL;
  const field: FieldId = job ? (round ? roundField(round, job.field) : job.field) : "swe";
  const selected = personas.find((p) => p.id === personaId);

  async function analyze() {
    const about = interviewerText.trim();
    // Only model the interviewer again if the description changed.
    const rebuild = about && about !== custom?.from;
    setBusy(rebuild ? "Reading the job and your interviewer…" : "Reading the job…");
    setError("");
    setNote("");
    const res = await fetch("/api/jobs/analyze", {
      method: "POST",
      body: JSON.stringify({ text, guide: guideKey || undefined, company, role, interviewer: rebuild ? about : undefined }),
    });
    const data = await res.json();
    setBusy("");
    if (!res.ok) return setError(data.error);
    const next: Persona | undefined = rebuild ? data.interviewer : about ? custom?.persona : undefined;
    setCustom(next ? { persona: next, from: about } : null);
    setJob(data.job);
    setPersonas(next && !rebuild ? [next, ...data.personas.filter((p: Persona) => p.id !== next.id)] : data.personas);
    setNote(data.note ?? "");
    setRoundId("");
    setPersonaId("");
    setStep(1);
  }

  function chooseRound(r: Round | typeof ALL) {
    if (!job) return;
    if (r === ALL) return setRoundId(ALL);
    setRoundId(r.id);
    setPersonaId(custom?.persona.id ?? pickInterviewer(r, personas, roundField(r, job.field)));
    setFocus(r.focus ?? []);
    if (paid) setLength(lengthForRound(r));
  }

  async function buildTwin() {
    if (!job) return;
    setBusy("Building the interviewer…");
    setError("");
    const res = await fetch("/api/personas", { method: "POST", body: JSON.stringify({ text: profileText, job: { ...job, field } }) });
    const data = await res.json();
    setBusy("");
    if (!res.ok) return setError(data.error);
    setPersonas([data.persona, ...personas]);
    setPersonaId(data.persona.id);
    setCustom({ persona: data.persona, from: "" });
    setShowTwin(false);
    setProfileText("");
  }

  async function create() {
    if (!job) return;
    setBusy("Creating your interview…");
    setError("");
    const url = loop ? "/api/loops" : "/api/interviews";
    const res = await fetch(url, {
      method: "POST",
      body: JSON.stringify({
        jobAdText: text,
        job,
        roundId: loop ? undefined : roundId,
        personaId,
        mode,
        length,
        difficulty,
        medium,
        focus,
        timed,
        goalId: goalId || undefined,
      }),
    });
    const data = await res.json();
    setBusy("");
    if (!res.ok) return setError(data.error);
    router.push(loop ? `/loops/${data.id}` : `/invites/${data.id}`);
  }

  const summary = job ? (loop ? `The whole process · ${job.title}, ${job.company}` : round ? `${round.label} · ${job.title}, ${job.company}` : "") : "";

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-8">
        <h1 className="font-serif text-[34px]">Set up a practice interview</h1>
        {goalId && <p className="mt-1 text-ink-soft">For your goal: {goals.find((g) => g.id === goalId)?.title}</p>}
        <div className="mt-4 flex flex-wrap gap-x-6 gap-y-1 text-sm">
          {STEP_LABELS.map((s, i) => (
            <span key={s} className={i === step ? "text-ink" : i < step ? "text-ink-soft" : "text-muted"}>
              {i + 1}. {s}
            </span>
          ))}
        </div>
      </div>

      {step === 0 && (
        <section className="animate-fade-in space-y-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label hint="Optional if the ad names it.">Company</Label>
              <Input
                value={company}
                onChange={(e) => {
                  setCompany(e.target.value);
                  setGuideKey("");
                }}
                placeholder="e.g. Northwind Payments"
                autoComplete="organization"
              />
            </div>
            <div>
              <Label hint="The exact title, if you know it.">Role</Label>
              <Input
                value={role}
                onChange={(e) => {
                  setRole(e.target.value);
                  setGuideKey("");
                }}
                placeholder="e.g. Software Engineer Intern, Backend"
                autoComplete="organization-title"
              />
            </div>
          </div>
          <div>
            <Label hint="Paste the full ad. It tells us what the role needs and helps us find the company's process. With only the company and role, we use what we know about them.">
              Job description
            </Label>
            <Textarea
              rows={10}
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setGuideKey("");
              }}
              placeholder="Paste the job ad here…"
            />
          </div>
          <div>
            <Label hint="Optional. Their title and team, or the text of their public profile (for example their LinkedIn page). We keep their professional background only; their name and anything personal are dropped.">
              Who will interview you?
            </Label>
            <Textarea
              rows={3}
              value={interviewerText}
              onChange={(e) => setInterviewerText(e.target.value)}
              placeholder="e.g. Staff engineer on the payments team, about eight years at the company"
            />
          </div>
          <div>
            <div className="mb-2 text-sm text-muted">Or start from a company guide</div>
            <div className="flex flex-wrap gap-2">
              {examples.map((s) => (
                <Chip
                  key={s.key}
                  selected={guideKey === s.key}
                  onClick={() => {
                    setText(s.text);
                    setCompany(s.company);
                    setRole(s.role);
                    setGuideKey(s.key);
                  }}
                >
                  {s.label}
                </Chip>
              ))}
            </div>
            <Link href="/explore" className="mt-3 inline-block text-sm text-accent hover:underline">Browse all roles in Explore</Link>
          </div>
          {error && <Notice tone="sand">{error}</Notice>}
          <div className="flex justify-end">
            <Button onClick={analyze} disabled={!(text.trim() || role.trim() || guideKey) || !!busy}>{busy || "Continue"}</Button>
          </div>
        </section>
      )}

      {step === 1 && job && proc && (
        <section className="animate-fade-in space-y-6">
          <Card className="space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="font-medium">{job.title}</div>
                <div className="text-sm text-ink-soft">
                  {job.company}
                  {proc.role ? ` · ${proc.role.team}` : ""}
                  {job.location ? ` · ${job.location}` : ""}
                </div>
              </div>
              <Badge tone="accent">fr-{field}-interviewer</Badge>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-sm text-ink-soft">
              <span>Field</span>
              <Select
                className="w-auto py-1.5"
                value={job.field}
                onChange={(e) => {
                  setJob({ ...job, field: e.target.value as FieldId });
                  setFocus([]);
                  if (proc.source === "typical") setRoundId("");
                }}
              >
                {FIELD_IDS.map((f) => (
                  <option key={f} value={f}>{FIELDS[f].label}</option>
                ))}
              </Select>
            </div>
          </Card>
          {note && <Notice tone="sand">{note}</Notice>}

          <div>
            <Label
              hint={
                proc.source === "guide"
                  ? `The process for this exact role, from ${proc.role.reports} candidate reports.`
                  : `We don't have a guide for this role yet, so this is the usual process for ${FIELDS[job.field].label.toLowerCase()} roles.`
              }
            >
              Which round do you want to practise?
            </Label>
            <ol className="space-y-3">
              {rounds.map((r, i) =>
                isSimulated(r) ? (
                  <li key={r.id}>
                    <Choice
                      selected={roundId === r.id}
                      onClick={() => chooseRound(r)}
                      title={
                        <span className="flex items-center gap-3">
                          <Num n={i + 1} />
                          {r.label}
                        </span>
                      }
                      description={
                        <span className="ml-9 block">
                          {r.detail}
                          {r.with ? ` With ${lc(r.with)}.` : ""}
                        </span>
                      }
                      aside={r.minutes ? <span className="shrink-0 text-sm text-muted">{r.minutes} min</span> : null}
                    />
                  </li>
                ) : (
                  <li key={r.id} className="flex items-start justify-between gap-4 rounded-2xl border border-dashed border-line-strong p-4">
                    <div>
                      <div className="flex items-center gap-3 text-ink-soft">
                        <Num n={i + 1} muted />
                        {r.label}
                      </div>
                      <div className="ml-9 mt-0.5 text-sm text-muted">
                        {r.detail} Firstround practises the live interviews, so online assessments aren&apos;t simulated.
                      </div>
                    </div>
                    <Badge className="shrink-0">Not simulated</Badge>
                  </li>
                ),
              )}
            </ol>

            {interviewRounds.length > 1 && (
              <div className={`mt-4 ${canLoop ? "" : "opacity-60"}`}>
                <Choice
                  selected={loop}
                  disabled={!canLoop}
                  onClick={() => chooseRound(ALL)}
                  title="The whole process"
                  description={`All ${interviewRounds.length} interview rounds in order, each with its own interviewer, then a hiring-committee style debrief.${canLoop ? "" : " Available with Pro."}`}
                />
                {!canLoop && (
                  <Link href="/pricing" className="mt-2 inline-block text-sm text-accent hover:underline">See plans</Link>
                )}
              </div>
            )}
          </div>

          {error && <Notice tone="sand">{error}</Notice>}
          <div className="flex justify-between">
            <Button variant="ghost" onClick={() => setStep(0)}>Back</Button>
            <Button onClick={() => setStep(loop ? 3 : 2)} disabled={!roundId}>Continue</Button>
          </div>
        </section>
      )}

      {step === 2 && job && round && (
        <section className="animate-fade-in space-y-6">
          <p className="text-ink-soft">{summary}</p>
          <div>
            <Label hint={round.with ? `In the real process, this round is usually run by ${lc(round.with)}.` : "Choose who you'd like to practise with."}>
              Interviewer
            </Label>
            <div className="space-y-3">
              {personas.map((p) => (
                <Choice
                  key={p.id}
                  selected={p.id === personaId}
                  onClick={() => setPersonaId(p.id)}
                  title={
                    <span className="flex items-center gap-3">
                      <Avatar name={p.displayName} verified={p.kind === "verified"} size={40} />
                      <span>
                        {p.displayName}
                        <span className="ml-2 text-sm font-normal text-ink-soft">
                          {p.kind === "general" ? "General interviewer" : p.kind === "senior" ? "Tough senior expert" : p.headline}
                        </span>
                      </span>
                    </span>
                  }
                  description={<span className="ml-[52px] block">{backgroundLine(p) || p.about}</span>}
                  aside={
                    p.id === custom?.persona.id ? (
                      <Badge tone="accent">Your interviewer</Badge>
                    ) : p.kind === "verified" ? (
                      <Badge tone="sage">Verified twin</Badge>
                    ) : p.kind === "role_based" ? (
                      <Badge>At {job.company}</Badge>
                    ) : null
                  }
                />
              ))}
            </div>
            {selected && (
              <Link href={`/interviewers/${selected.id}`} target="_blank" className="mt-2 inline-block text-sm text-accent hover:underline">
                View {selected.displayName}&apos;s profile
              </Link>
            )}
          </div>

          {!custom && (
            <Card className="bg-paper">
              {!showTwin ? (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="font-medium">Know who will interview you?</div>
                    <div className="text-sm text-ink-soft">Paste the text of their public profile (for example their LinkedIn page) and we&apos;ll model the interviewer on their professional background.</div>
                  </div>
                  <Button variant="secondary" onClick={() => setShowTwin(true)}>Model my interviewer</Button>
                </div>
              ) : (
                <div className="space-y-3">
                  <Label hint="We keep their professional background: roles, employers, education, skills. Their name, contact details and anything personal are dropped, and the pasted text isn't stored.">
                    Public profile text
                  </Label>
                  <Textarea rows={6} value={profileText} onChange={(e) => setProfileText(e.target.value)} placeholder="e.g. the 'About' and 'Experience' sections of their public profile" />
                  <div className="flex justify-end gap-2">
                    <Button variant="ghost" onClick={() => setShowTwin(false)}>Cancel</Button>
                    <Button onClick={buildTwin} disabled={!profileText.trim() || !!busy}>{busy || "Build interviewer"}</Button>
                  </div>
                </div>
              )}
            </Card>
          )}

          {error && <Notice tone="sand">{error}</Notice>}
          <div className="flex justify-between">
            <Button variant="ghost" onClick={() => setStep(1)}>Back</Button>
            <Button onClick={() => setStep(3)} disabled={!personaId}>Continue</Button>
          </div>
        </section>
      )}

      {step === 3 && job && (round || loop) && (
        <section className="animate-fade-in space-y-7">
          <p className="text-ink-soft">{summary}</p>
          <div>
            <Label>Mode</Label>
            <div className="grid gap-3 sm:grid-cols-2">
              <Choice selected={mode === "coach"} onClick={() => setMode("coach")} title="Coach" description="Hints when you're stuck and a short tip after answers. Good for a first try." />
              <Choice selected={mode === "exam"} onClick={() => setMode("exam")} title="Exam" description="Feels like the real interview. Feedback only at the end." />
            </div>
          </div>

          <div>
            <Label>Timing</Label>
            <div className="grid gap-3 sm:grid-cols-2">
              <Choice
                selected={!timed}
                onClick={() => setTimed(false)}
                title="Untimed"
                description="Move through the stages at your own pace. Pause whenever you need."
              />
              <Choice
                selected={timed}
                onClick={() => setTimed(true)}
                title="Timed"
                description={`A fixed ${LENGTH_MINUTES[length]} minutes${loop ? " per round" : ""} with a visible clock, like the real interview. It can't be paused once it starts.`}
              />
            </div>
          </div>

          <div className="grid gap-6 sm:grid-cols-3">
            <div>
              <Label hint={round?.minutes ? `The real round is about ${round.minutes} min.` : undefined}>Length</Label>
              <Select value={length} onChange={(e) => setLength(e.target.value as Length)}>
                {(["short", "standard", "long"] as Length[]).map((l) => (
                  <option key={l} value={l} disabled={!paid && l !== "short"}>
                    {timed ? `${LENGTH_MINUTES[l]} minutes` : LENGTH_LABEL[l]}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label>Difficulty</Label>
              <Select value={difficulty} onChange={(e) => setDifficulty(e.target.value as Difficulty)}>
                <option value="gentle">Gentle</option>
                <option value="realistic">Realistic</option>
                <option value="challenging">Challenging</option>
              </Select>
            </div>
            <div>
              <Label>Answer by</Label>
              <Select value={medium} onChange={(e) => setMedium(e.target.value as Medium)}>
                <option value="voice">Speaking</option>
                <option value="text">Typing</option>
              </Select>
            </div>
          </div>

          {!loop && (
            <div>
              <Label hint="Optional. The interviewer will make sure these come up.">Anything you want to focus on?</Label>
              <div className="flex flex-wrap gap-2">
                {fieldCompetencies(field).map((c) => (
                  <Chip
                    key={c.id}
                    selected={focus.includes(c.id)}
                    onClick={() => setFocus(focus.includes(c.id) ? focus.filter((x) => x !== c.id) : [...focus, c.id])}
                  >
                    {c.label}
                  </Chip>
                ))}
              </div>
            </div>
          )}

          {goals.length > 0 && (
            <div>
              <Label hint="Optional. The interview counts towards this goal's progress.">Goal</Label>
              <Select value={goalId} onChange={(e) => setGoalId(e.target.value)}>
                <option value="">No goal</option>
                {goals.map((g) => (
                  <option key={g.id} value={g.id}>{g.title}</option>
                ))}
              </Select>
            </div>
          )}

          {!paid && (
            <Notice>
              On the free plan, interviews are short ({freeLeft} left this week).{" "}
              <Link href="/pricing" className="text-accent hover:underline">See plans</Link>
            </Notice>
          )}
          {error && <Notice tone="sand">{error}</Notice>}
          <div className="flex justify-between">
            <Button variant="ghost" onClick={() => setStep(loop ? 1 : 2)}>Back</Button>
            <Button onClick={create} disabled={!!busy}>{busy || (loop ? "Create the rounds" : "Create interview")}</Button>
          </div>
        </section>
      )}
    </div>
  );
}
