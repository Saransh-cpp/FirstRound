"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Card, Input, Label, Notice, Select, SectionTitle } from "./ui";
import type { Profile } from "@/lib/types";

function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <label className="flex items-start justify-between gap-6 py-3">
      <span>
        <span className="block text-[15px]">{label}</span>
        {hint && <span className="block text-sm text-muted">{hint}</span>}
      </span>
      <input type="checkbox" className="mt-1 h-4 w-4" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

export function SettingsForm({ profile, backendLabel, offline, livekit }: { profile: Profile; backendLabel: string; offline: boolean; livekit: boolean }) {
  const router = useRouter();
  const [p, setP] = useState(profile);
  const [saved, setSaved] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  async function save(next: Profile) {
    setP(next);
    await fetch("/api/profile", { method: "PATCH", body: JSON.stringify(next) });
    setSaved(true);
    setTimeout(() => setSaved(false), 1500);
    router.refresh();
  }
  const setting = (k: keyof Profile["settings"], v: boolean | number) => save({ ...p, settings: { ...p.settings, [k]: v } });

  return (
    <div className="space-y-8">
      <Card className="space-y-4">
        <SectionTitle>Profile</SectionTitle>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label>Name</Label>
            <Input value={p.name} onChange={(e) => setP({ ...p, name: e.target.value })} onBlur={() => save(p)} />
          </div>
          <div>
            <Label>Interview language</Label>
            <Select value={p.language} onChange={(e) => save({ ...p, language: e.target.value })}>
              <option value="en-US">English (US)</option>
              <option value="en-GB">English (UK)</option>
              <option value="fr-CH">French (Switzerland)</option>
              <option value="de-CH">German (Switzerland)</option>
            </Select>
          </div>
          <div>
            <Label>Real interview date</Label>
            <Input type="date" value={p.realInterviewDate ?? ""} onChange={(e) => save({ ...p, realInterviewDate: e.target.value || undefined })} />
          </div>
        </div>
        <div className="space-y-1 text-sm text-muted">
          <p>{p.cv ? `CV: ${p.cv.headline}` : "No CV added yet."}</p>
          <p>{p.background ? `Background: ${p.background.source === "summary" ? "written summary" : "from LinkedIn"}` : "No background added yet."}</p>
          <a href="/onboarding" className="text-accent hover:underline">Update CV and background</a>
        </div>
      </Card>

      <Card>
        <SectionTitle>During interviews</SectionTitle>
        <div className="divide-y divide-line">
          <Toggle label="Show captions" hint="See the interviewer's words as they speak." checked={p.settings.captions} onChange={(v) => setting("captions", v)} />
          <Toggle label="Show elapsed time" hint="For untimed interviews. Timed interviews always show the remaining time." checked={p.settings.showTimer} onChange={(v) => setting("showTimer", v)} />
          <Toggle label="Assessor view (demo)" hint="Shows how the grader tracks each area during the interview. Useful for demos, distracting for practice." checked={p.settings.assessorLens} onChange={(v) => setting("assessorLens", v)} />
          <label className="flex items-center justify-between gap-6 py-3">
            <span className="text-[15px]">Interviewer speaking speed</span>
            <input type="range" min={0.8} max={1.2} step={0.05} value={p.settings.speakingRate} onChange={(e) => setting("speakingRate", Number(e.target.value))} />
          </label>
        </div>
      </Card>

      <Card className="space-y-3">
        <SectionTitle>Data</SectionTitle>
        <Toggle label="Help improve Firstround" hint="Use my anonymised sessions and ratings to improve the models." checked={p.improveOptIn} onChange={(v) => save({ ...p, improveOptIn: v })} />
        <div className="flex flex-wrap gap-3 pt-2">
          <a href="/api/data" className="inline-flex items-center rounded-full border border-line-strong bg-card px-5 py-2.5 text-[15px]">Download my data</a>
          {!confirmReset ? (
            <Button variant="ghost" onClick={() => setConfirmReset(true)}>Delete everything</Button>
          ) : (
            <Button
              variant="secondary"
              onClick={async () => {
                await fetch("/api/data", { method: "DELETE" });
                router.push("/");
              }}
            >
              Confirm: delete all interviews and profile
            </Button>
          )}
        </div>
      </Card>

      <Card className="space-y-2 text-sm text-ink-soft">
        <SectionTitle>System</SectionTitle>
        <p>Models: {backendLabel}{offline ? ". Add ANTHROPIC_API_KEY to .env.local, or install and log in to the claude CLI." : ""}</p>
        <p>Voice: {livekit ? "LiveKit (Deepgram Flux + Cartesia)" : "browser speech (add LiveKit keys for studio-quality voice)"}</p>
      </Card>
      {saved && <Notice tone="sage">Saved</Notice>}
    </div>
  );
}
