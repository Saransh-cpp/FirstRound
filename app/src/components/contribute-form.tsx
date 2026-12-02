"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Card, Input, Label, Notice, Select, Textarea } from "./ui";

export function ContributeForm() {
  const router = useRouter();
  const [f, setF] = useState({
    company: "", role: "", roundType: "Technical", month: new Date().toISOString().slice(0, 7),
    interviewerRole: "", questions: "", notes: "", difficulty: 3, nda: false,
  });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "sage" | "sand"; text: string } | null>(null);
  const set = (k: keyof typeof f, v: string | number | boolean) => setF({ ...f, [k]: v });

  async function submit() {
    setBusy(true);
    setMsg(null);
    const res = await fetch("/api/contribute", { method: "POST", body: JSON.stringify(f) });
    const d = await res.json();
    setBusy(false);
    if (!res.ok) return setMsg({ tone: "sand", text: d.error });
    setMsg({
      tone: "sage",
      text: d.experience.status === "published" ? "Thank you. Your report is published and one interview was added to your account." : "Thank you. We couldn't publish this one.",
    });
    setF({ ...f, questions: "", notes: "", interviewerRole: "" });
    router.refresh();
  }

  return (
    <Card className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <div><Label>Company</Label><Input value={f.company} onChange={(e) => set("company", e.target.value)} /></div>
        <div><Label>Role</Label><Input value={f.role} onChange={(e) => set("role", e.target.value)} placeholder="e.g. Software Engineer Intern" /></div>
        <div>
          <Label>Round</Label>
          <Select value={f.roundType} onChange={(e) => set("roundType", e.target.value)}>
            {["Recruiter call", "Technical", "System design", "Case", "Behavioural", "Hiring manager", "Final round"].map((r) => <option key={r}>{r}</option>)}
          </Select>
        </div>
        <div><Label hint="Recent reports help most.">When</Label><Input type="month" value={f.month} onChange={(e) => set("month", e.target.value)} /></div>
        <div className="sm:col-span-2"><Label hint="Their role only, never their name.">Interviewer&apos;s role</Label><Input value={f.interviewerRole} onChange={(e) => set("interviewerRole", e.target.value)} placeholder="e.g. Senior backend engineer" /></div>
      </div>
      <div><Label hint="One per line, in your own words.">Questions you were asked</Label><Textarea rows={5} value={f.questions} onChange={(e) => set("questions", e.target.value)} /></div>
      <div><Label>Anything that would help others prepare?</Label><Textarea rows={3} value={f.notes} onChange={(e) => set("notes", e.target.value)} /></div>
      <div className="flex flex-wrap items-center gap-3">
        <Label>Difficulty</Label>
        {[1, 2, 3, 4, 5].map((d) => (
          <button key={d} onClick={() => set("difficulty", d)} className={`h-8 w-8 rounded-full border text-sm ${f.difficulty === d ? "border-accent bg-accent-soft" : "border-line-strong text-muted"}`}>{d}</button>
        ))}
      </div>
      <label className="flex items-start gap-3 text-[15px]">
        <input type="checkbox" className="mt-1" checked={f.nda} onChange={(e) => set("nda", e.target.checked)} />
        I&apos;m not sharing anything covered by a confidentiality agreement.
      </label>
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
      <div className="flex justify-end">
        <Button onClick={submit} disabled={busy || !f.company.trim() || !f.questions.trim()}>{busy ? "Removing personal details…" : "Share"}</Button>
      </div>
    </Card>
  );
}
