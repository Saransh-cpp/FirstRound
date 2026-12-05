"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Logo } from "@/components/logo";
import { MicCheck } from "@/components/mic-check";
import { Badge, Button, Card, Chip, Choice, Input, Label, Select, Textarea } from "@/components/ui";
import { FIELDS } from "@/lib/fields";
import { FIELD_IDS, type FieldId, type Level, type ParsedCV, type Profile } from "@/lib/types";

const STEPS = ["About you", "Your CV", "Your background", "What you're preparing for", "Before you start"];

export function OnboardingFlow({ initialProfile }: { initialProfile: Profile }) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [profile, setProfile] = useState<Profile>(initialProfile);
  const [cvText, setCvText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [cv, setCv] = useState<ParsedCV | undefined>(initialProfile.cv);
  const [busy, setBusy] = useState(false);
  const [bgSource, setBgSource] = useState<"linkedin_pdf" | "linkedin_text" | "summary">("linkedin_pdf");
  const [bgFile, setBgFile] = useState<File | null>(null);
  const [bgText, setBgText] = useState("");
  const [error, setError] = useState("");

  const set = (patch: Partial<Profile>) => setProfile({ ...profile, ...patch });

  async function save(patch: Partial<Profile>) {
    const res = await fetch("/api/profile", { method: "PATCH", body: JSON.stringify(patch) });
    setProfile(await res.json());
  }

  async function readCv() {
    setBusy(true);
    setError("");
    const form = new FormData();
    if (file) form.set("file", file);
    form.set("text", cvText);
    const res = await fetch("/api/cv", { method: "POST", body: form });
    const data = await res.json();
    setBusy(false);
    if (!res.ok) return setError(data.error);
    setCv(data.cv);
    setProfile(data.profile);
  }

  async function addBackground() {
    setBusy(true);
    setError("");
    const form = new FormData();
    form.set("source", bgSource);
    if (bgSource === "linkedin_pdf" && bgFile) form.set("file", bgFile);
    else form.set("text", bgText);
    const res = await fetch("/api/background", { method: "POST", body: form });
    const data = await res.json();
    setBusy(false);
    if (!res.ok) return setError(data.error);
    setProfile(data.profile);
    setCv(data.profile.cv);
  }

  async function finish() {
    await save({ ...profile, onboarded: true });
    router.push("/practice");
  }

  return (
    <div className="mx-auto w-full max-w-2xl px-6 py-10">
      <div className="mb-12 flex items-center justify-between">
        <Logo />
        <span className="text-sm text-muted">
          Step {step + 1} of {STEPS.length}
        </span>
      </div>
      <div className="mb-8 flex gap-2" aria-hidden>
        {STEPS.map((s, i) => (
          <span key={s} className={`h-1 flex-1 rounded-full ${i <= step ? "bg-accent" : "bg-line"}`} />
        ))}
      </div>

      {step === 0 && (
        <section className="animate-fade-in space-y-6">
          <h1 className="font-serif text-3xl">What should we call you?</h1>
          <div>
            <Label>First name</Label>
            <Input value={profile.name} onChange={(e) => set({ name: e.target.value })} placeholder="Your first name" autoFocus />
          </div>
          <div>
            <Label hint="Interviews and speech recognition use this language.">Interview language</Label>
            <Select value={profile.language} onChange={(e) => set({ language: e.target.value })}>
              <option value="en-US">English (US)</option>
              <option value="en-GB">English (UK)</option>
              <option value="fr-CH">French (Switzerland)</option>
              <option value="de-CH">German (Switzerland)</option>
            </Select>
          </div>
          <div className="flex justify-end">
            <Button onClick={() => save({ name: profile.name, language: profile.language }).then(() => setStep(1))} disabled={!profile.name.trim()}>
              Continue
            </Button>
          </div>
        </section>
      )}

      {step === 1 && (
        <section className="animate-fade-in space-y-6">
          <div>
            <h1 className="font-serif text-3xl">Your CV</h1>
            <p className="mt-2 text-ink-soft">Interviewers ask about your own projects. We use your CV to make the questions about you.</p>
          </div>
          {!cv ? (
            <>
              <div>
                <Label hint="PDF works best.">Upload</Label>
                <Input type="file" accept="application/pdf,.txt,.md" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
              </div>
              <div>
                <Label>Or paste the text</Label>
                <Textarea rows={8} value={cvText} onChange={(e) => setCvText(e.target.value)} placeholder="Education, projects, experience, skills…" />
              </div>
              {error && <p className="text-sm text-sand">{error}</p>}
              <div className="flex justify-between">
                <Button variant="ghost" onClick={() => setStep(0)}>Back</Button>
                <Button onClick={readCv} disabled={busy || (!file && !cvText.trim())}>{busy ? "Reading your CV…" : "Read my CV"}</Button>
              </div>
            </>
          ) : (
            <>
              <Card className="space-y-4">
                <div className="text-sm text-muted">This is what we understood. You can change it later in settings.</div>
                <div className="font-medium">{cv.headline}</div>
                {cv.education.length > 0 && <div className="text-[15px] text-ink-soft">{cv.education.join(" · ")}</div>}
                {cv.skills.length > 0 && (
                  <div className="flex flex-wrap gap-2">{cv.skills.map((s) => <Badge key={s}>{s}</Badge>)}</div>
                )}
                {cv.projects.length > 0 && (
                  <ul className="space-y-1 text-[15px] text-ink-soft">
                    {cv.projects.map((p) => <li key={p.name}>· {p.name}</li>)}
                  </ul>
                )}
              </Card>
              <div className="flex justify-between">
                <Button variant="ghost" onClick={() => setCv(undefined)}>Use a different CV</Button>
                <Button onClick={() => setStep(2)}>Continue</Button>
              </div>
            </>
          )}
        </section>
      )}

      {step === 2 && (
        <section className="animate-fade-in space-y-6">
          <div>
            <h1 className="font-serif text-3xl">Your background</h1>
            <p className="mt-2 text-ink-soft">
              Interviewers look you up before they meet you. Add your professional background so your interviews can, too. This is required before your first interview.
            </p>
          </div>
          {profile.background ? (
            <>
              <Card className="space-y-2">
                <div className="text-sm text-muted">
                  Added {profile.background.source === "summary" ? "as a summary" : "from LinkedIn"}
                </div>
                <p className="text-[15px] text-ink-soft">{profile.background.summary}</p>
              </Card>
              <div className="flex justify-between">
                <Button variant="ghost" onClick={() => setProfile({ ...profile, background: undefined })}>Replace</Button>
                <Button onClick={() => setStep(3)}>Continue</Button>
              </div>
            </>
          ) : (
            <>
              <div className="grid gap-3 sm:grid-cols-3">
                {(
                  [
                    ["linkedin_pdf", "LinkedIn PDF", "Upload the PDF of your profile"],
                    ["linkedin_text", "Paste from LinkedIn", "Copy the text of your profile"],
                    ["summary", "Write a summary", "A few sentences about you"],
                  ] as const
                ).map(([id, title, desc]) => (
                  <Choice key={id} selected={bgSource === id} onClick={() => setBgSource(id)} title={title} description={desc} />
                ))}
              </div>
              {bgSource === "linkedin_pdf" && (
                <div>
                  <Label hint="On your LinkedIn profile, open More, choose Save to PDF, then upload the file here.">LinkedIn profile PDF</Label>
                  <Input type="file" accept="application/pdf" onChange={(e) => setBgFile(e.target.files?.[0] ?? null)} />
                </div>
              )}
              {bgSource === "linkedin_text" && (
                <div>
                  <Label hint="About, Experience, Education and Skills sections.">Profile text</Label>
                  <Textarea rows={8} value={bgText} onChange={(e) => setBgText(e.target.value)} />
                </div>
              )}
              {bgSource === "summary" && (
                <div>
                  <Label hint="What you study, what you've worked on, and what you're looking for.">Summary</Label>
                  <Textarea rows={6} value={bgText} onChange={(e) => setBgText(e.target.value)} />
                </div>
              )}
              {error && <p className="text-sm text-sand">{error}</p>}
              <div className="flex justify-between">
                <Button variant="ghost" onClick={() => setStep(1)}>Back</Button>
                <Button onClick={addBackground} disabled={busy || (bgSource === "linkedin_pdf" ? !bgFile : !bgText.trim())}>
                  {busy ? "Reading…" : "Add background"}
                </Button>
              </div>
            </>
          )}
        </section>
      )}

      {step === 3 && (
        <section className="animate-fade-in space-y-6">
          <h1 className="font-serif text-3xl">What are you preparing for?</h1>
          <div>
            <Label hint="Choose one or more.">Fields</Label>
            <div className="flex flex-wrap gap-2">
              {FIELD_IDS.map((f) => (
                <Chip
                  key={f}
                  selected={profile.fields.includes(f)}
                  onClick={() =>
                    set({ fields: profile.fields.includes(f) ? profile.fields.filter((x) => x !== f) : [...profile.fields, f as FieldId] })
                  }
                >
                  {FIELDS[f].label}
                </Chip>
              ))}
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label>Level</Label>
              <Select value={profile.level} onChange={(e) => set({ level: e.target.value as Level })}>
                <option value="intern">Internship</option>
                <option value="new_grad">Graduate role</option>
                <option value="junior">Junior</option>
                <option value="mid">Experienced</option>
              </Select>
            </div>
            <div>
              <Label hint="Optional. We'll suggest a gentle plan.">Real interview date</Label>
              <Input type="date" value={profile.realInterviewDate ?? ""} onChange={(e) => set({ realInterviewDate: e.target.value || undefined })} />
            </div>
          </div>
          <div className="flex justify-between">
            <Button variant="ghost" onClick={() => setStep(2)}>Back</Button>
            <Button
              disabled={!profile.fields.length}
              onClick={() => save({ fields: profile.fields, level: profile.level, realInterviewDate: profile.realInterviewDate }).then(() => setStep(4))}
            >
              Continue
            </Button>
          </div>
        </section>
      )}

      {step === 4 && (
        <section className="animate-fade-in space-y-6">
          <h1 className="font-serif text-3xl">Before you start</h1>
          <Card className="space-y-3 text-[15px] text-ink-soft">
            <p>You&apos;ll talk with an AI interviewer, not a real person. If you ask, it will say so.</p>
            <p>We keep a transcript of each interview so you can review it. Audio is not stored.</p>
            <p>Interviews last as long as the real round and are timed unless you choose untimed, which you can pause. In any interview you can ask for a question again, or type instead of speaking.</p>
          </Card>
          <label className="flex items-start gap-3 text-[15px]">
            <input
              type="checkbox"
              className="mt-1 h-4 w-4 accent-[var(--color-accent)]"
              checked={profile.improveOptIn}
              onChange={(e) => set({ improveOptIn: e.target.checked })}
            />
            <span>
              Help improve Firstround with my anonymised sessions <span className="text-muted">(optional, you can change this any time)</span>
            </span>
          </label>
          <div>
            <Label>Microphone</Label>
            <MicCheck />
          </div>
          <div className="flex justify-between">
            <Button variant="ghost" onClick={() => setStep(3)}>Back</Button>
            <Button onClick={finish}>Set up my first interview</Button>
          </div>
        </section>
      )}
    </div>
  );
}
