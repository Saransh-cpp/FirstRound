"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Card, Input, Label, Notice, Select, Textarea } from "./ui";
import { FIELDS } from "@/lib/fields";
import { FIELD_IDS } from "@/lib/types";

export function TwinForm({ companies }: { companies: { slug: string; name: string }[] }) {
  const router = useRouter();
  const [f, setF] = useState({
    name: "", role: "", team: "", companySlug: companies[0]?.slug ?? "", field: "swe", style: "", focus: "", impressedBy: "", about: "",
    voiceHint: "female", consentName: false, consentVoice: false, email: "",
  });
  const [msg, setMsg] = useState("");
  const set = (k: keyof typeof f, v: string | boolean) => setF({ ...f, [k]: v });

  async function submit() {
    const res = await fetch("/api/org/twins", { method: "POST", body: JSON.stringify(f) });
    const d = await res.json();
    if (!res.ok) return setMsg(d.error);
    setMsg(`${d.persona.displayName}'s twin is published.`);
    router.refresh();
  }

  return (
    <Card className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div><Label>Your name</Label><Input value={f.name} onChange={(e) => set("name", e.target.value)} /></div>
        <div><Label hint="We send a code to verify it's you (demo).">Work email</Label><Input type="email" value={f.email} onChange={(e) => set("email", e.target.value)} /></div>
        <div><Label>Role</Label><Input value={f.role} onChange={(e) => set("role", e.target.value)} placeholder="e.g. Engineering Manager" /></div>
        <div><Label>Team</Label><Input value={f.team} onChange={(e) => set("team", e.target.value)} /></div>
        <div>
          <Label>Company</Label>
          <Select value={f.companySlug} onChange={(e) => set("companySlug", e.target.value)}>
            {companies.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
          </Select>
        </div>
        <div>
          <Label>Field</Label>
          <Select value={f.field} onChange={(e) => set("field", e.target.value)}>
            {FIELD_IDS.map((x) => <option key={x} value={x}>{FIELDS[x].label}</option>)}
          </Select>
        </div>
      </div>
      <div><Label hint="Comma-separated, e.g. friendly, direct, story-focused">How you interview</Label><Input value={f.style} onChange={(e) => set("style", e.target.value)} /></div>
      <div><Label hint="Comma-separated">Topics you go deep on</Label><Input value={f.focus} onChange={(e) => set("focus", e.target.value)} /></div>
      <div><Label hint="Comma-separated">What impresses you</Label><Input value={f.impressedBy} onChange={(e) => set("impressedBy", e.target.value)} /></div>
      <div><Label>About your interviews</Label><Textarea rows={3} value={f.about} onChange={(e) => set("about", e.target.value)} /></div>
      <div>
        <Label hint="A consented voice clone can be recorded in the next step. Until then a similar stock voice is used.">Voice</Label>
        <Select value={f.voiceHint} onChange={(e) => set("voiceHint", e.target.value)}>
          <option value="female">Female voice</option>
          <option value="male">Male voice</option>
        </Select>
      </div>
      <label className="flex items-start gap-3 text-[15px]">
        <input type="checkbox" className="mt-1" checked={f.consentName} onChange={(e) => set("consentName", e.target.checked)} />
        I agree that an AI twin uses my name and interview style, and that candidates are told it is an AI.
      </label>
      <label className="flex items-start gap-3 text-[15px]">
        <input type="checkbox" className="mt-1" checked={f.consentVoice} onChange={(e) => set("consentVoice", e.target.checked)} />
        I agree to record a voice sample for a voice clone (optional).
      </label>
      {msg && <Notice tone="sage">{msg}</Notice>}
      <div className="flex justify-end">
        <Button onClick={submit} disabled={!f.name.trim() || !f.role.trim() || !f.consentName}>Publish twin</Button>
      </div>
    </Card>
  );
}
