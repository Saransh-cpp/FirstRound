"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Avatar, Badge, Button, Card, Chip, Choice, Label, Notice, Select, Textarea } from "./ui";
import { backgroundLine } from "@/lib/view";
import { FIELDS, fieldCompetencies, LENGTH_LABEL, LENGTH_MINUTES } from "@/lib/fields";
import { FIELD_IDS, type Difficulty, type FieldId, type Job, type Length, type Medium, type Mode, type Persona } from "@/lib/types";

const STEP_LABELS = ["The job", "Your interviewer", "Format"];

export function PracticeWizard({
  initialText,
  samples,
  canLoop,
  paid,
  freeLeft,
  goals,
  initialGoalId,
  initialFocus,
}: {
  goals: { id: string; title: string }[];
  initialGoalId?: string;
  initialFocus: string[];
  initialText: string;
  samples: { company: string; label: string; text: string }[];
  canLoop: boolean;
  paid: boolean;
  freeLeft: number;
}) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [text, setText] = useState(initialText);
  const [job, setJob] = useState<Job | null>(null);
  const [personas, setPersonas] = useState<Persona[]>([]);
  const [personaId, setPersonaId] = useState("");
  const [profileText, setProfileText] = useState("");
  const [showTwin, setShowTwin] = useState(false);
  const [mode, setMode] = useState<Mode>("coach");
  const [length, setLength] = useState<Length>(paid ? "standard" : "short");
  const [difficulty, setDifficulty] = useState<Difficulty>("realistic");
  const [medium, setMedium] = useState<Medium>("voice");
  const [focus, setFocus] = useState<string[]>(initialFocus);
  const [goalId, setGoalId] = useState(initialGoalId ?? "");
  const [loop, setLoop] = useState(false);
  const [timed, setTimed] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  async function analyze() {
    setBusy("Reading the job description…");
    setError("");
    const res = await fetch("/api/jobs/analyze", { method: "POST", body: JSON.stringify({ text }) });
    const data = await res.json();
    setBusy("");
    if (!res.ok) return setError(data.error);
    setJob(data.job);
    setPersonas(data.personas);
    setPersonaId(data.personas[0]?.id ?? "");
    setStep(1);
  }

  async function buildTwin() {
    if (!job) return;
    setBusy("Building the interviewer…");
    setError("");
    const res = await fetch("/api/personas", { method: "POST", body: JSON.stringify({ text: profileText, job }) });
    const data = await res.json();
    setBusy("");
    if (!res.ok) return setError(data.error);
    setPersonas([data.persona, ...personas]);
    setPersonaId(data.persona.id);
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
      body: JSON.stringify({ jobAdText: text, job, personaId, mode, length, difficulty, medium, focus, timed, goalId: goalId || undefined }),
    });
    const data = await res.json();
    setBusy("");
    if (!res.ok) return setError(data.error);
    router.push(loop ? `/loops/${data.id}` : `/invites/${data.id}`);
  }

  const selected = personas.find((p) => p.id === personaId);

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-8">
        <h1 className="font-serif text-[34px]">Set up a practice interview</h1>
        {goalId && <p className="mt-1 text-ink-soft">For your goal: {goals.find((g) => g.id === goalId)?.title}</p>}
        <div className="mt-4 flex gap-6 text-sm">
          {STEP_LABELS.map((s, i) => (
            <span key={s} className={i === step ? "text-ink" : i < step ? "text-ink-soft" : "text-muted"}>
              {i + 1}. {s}
            </span>
          ))}
        </div>
      </div>

      {step === 0 && (
        <section className="animate-fade-in space-y-5">
          <div>
            <Label hint="Paste the full description. We use it to pick the right interviewer and questions.">Job description</Label>
            <Textarea rows={12} value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste the job ad here…" />
          </div>
          <div>
            <div className="mb-2 text-sm text-muted">Or try an example</div>
            <div className="flex flex-wrap gap-2">
              {samples.map((s) => (
                <Chip key={s.company} onClick={() => setText(s.text)}>{s.label}</Chip>
              ))}
            </div>
          </div>
          {error && <Notice tone="sand">{error}</Notice>}
          <div className="flex justify-end">
            <Button onClick={analyze} disabled={!text.trim() || !!busy}>{busy || "Continue"}</Button>
          </div>
        </section>
      )}

      {step === 1 && job && (
        <section className="animate-fade-in space-y-6">
          <Card className="space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="font-medium">{job.title}</div>
                <div className="text-sm text-ink-soft">
                  {job.company}
                  {job.location ? ` · ${job.location}` : ""}
                </div>
              </div>
              <Badge tone="accent">fr-{job.field}-interviewer</Badge>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-sm text-ink-soft">
              <span>Field</span>
              <Select
                className="w-auto py-1.5"
                value={job.field}
                onChange={(e) => {
                  setJob({ ...job, field: e.target.value as FieldId });
                  setFocus([]);
                }}
              >
                {FIELD_IDS.map((f) => (
                  <option key={f} value={f}>{FIELDS[f].label}</option>
                ))}
              </Select>
            </div>
          </Card>

          <div>
            <Label hint="Choose who you'd like to practise with.">Interviewer</Label>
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
                    p.kind === "verified" ? <Badge tone="sage">Verified twin</Badge> : p.kind === "role_based" ? <Badge>Your next interviewer</Badge> : null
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

          {error && <Notice tone="sand">{error}</Notice>}
          <div className="flex justify-between">
            <Button variant="ghost" onClick={() => setStep(0)}>Back</Button>
            <Button onClick={() => setStep(2)} disabled={!personaId}>Continue</Button>
          </div>
        </section>
      )}

      {step === 2 && job && (
        <section className="animate-fade-in space-y-7">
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
                description={`A fixed ${LENGTH_MINUTES[length]} minutes with a visible clock, like the real interview. It can't be paused once it starts.`}
              />
            </div>
          </div>

          <div className="grid gap-6 sm:grid-cols-3">
            <div>
              <Label>Length</Label>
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

          <div>
            <Label hint="Optional. The interviewer will make sure these come up.">Anything you want to focus on?</Label>
            <div className="flex flex-wrap gap-2">
              {fieldCompetencies(job.field).map((c) => (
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

          <Card className="bg-paper">
            <label className={`flex items-start gap-3 ${canLoop ? "" : "opacity-60"}`}>
              <input type="checkbox" className="mt-1 h-4 w-4" checked={loop} disabled={!canLoop} onChange={(e) => setLoop(e.target.checked)} />
              <span>
                <span className="font-medium">Practise the full process</span>
                <span className="block text-sm text-ink-soft">
                  Three rounds (screening, technical, hiring manager) with different interviewers, then a hiring-committee style debrief.
                  {!canLoop && <> Available with <Link href="/pricing" className="text-accent hover:underline">Pro</Link>.</>}
                </span>
              </span>
            </label>
          </Card>

          {!paid && (
            <Notice>
              On the free plan, interviews are short ({freeLeft} left this week).{" "}
              <Link href="/pricing" className="text-accent hover:underline">See plans</Link>
            </Notice>
          )}
          {error && <Notice tone="sand">{error}</Notice>}
          <div className="flex justify-between">
            <Button variant="ghost" onClick={() => setStep(1)}>Back</Button>
            <Button onClick={create} disabled={!!busy}>{busy || "Create interview"}</Button>
          </div>
        </section>
      )}
    </div>
  );
}
