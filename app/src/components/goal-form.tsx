"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Card, Input, Label, Notice, Select, Textarea } from "./ui";
import { FIELDS } from "@/lib/fields";
import { FIELD_IDS } from "@/lib/types";

export function GoalForm({ companies }: { companies: string[] }) {
  const router = useRouter();
  const [f, setF] = useState({ title: "", company: "", role: "", field: "", targetDate: "", targetInterviews: 5, jobAdText: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = (k: keyof typeof f, v: string | number) => setF({ ...f, [k]: v });

  async function create() {
    setBusy(true);
    setError("");
    const res = await fetch("/api/goals", { method: "POST", body: JSON.stringify({ ...f, field: f.field || undefined }) });
    const d = await res.json();
    setBusy(false);
    if (!res.ok) return setError(d.error);
    router.push(`/goals/${d.goal.id}`);
  }

  return (
    <Card className="space-y-5">
      <div>
        <Label>Goal</Label>
        <Input value={f.title} onChange={(e) => set("title", e.target.value)} placeholder="Get an internship at Jump" autoFocus />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label>Company</Label>
          <Input list="goal-companies" value={f.company} onChange={(e) => set("company", e.target.value)} placeholder="Jump" />
          <datalist id="goal-companies">{companies.map((c) => <option key={c} value={c} />)}</datalist>
        </div>
        <div>
          <Label>Role</Label>
          <Input value={f.role} onChange={(e) => set("role", e.target.value)} placeholder="Quant research intern" />
        </div>
        <div>
          <Label>Field</Label>
          <Select value={f.field} onChange={(e) => set("field", e.target.value)}>
            <option value="">Choose later</option>
            {FIELD_IDS.map((x) => <option key={x} value={x}>{FIELDS[x].label}</option>)}
          </Select>
        </div>
        <div>
          <Label hint="Your real interview or application deadline.">Target date</Label>
          <Input type="date" value={f.targetDate} onChange={(e) => set("targetDate", e.target.value)} />
        </div>
      </div>
      <div>
        <Label hint="How many practice interviews you want to do for this goal.">Practice interviews</Label>
        <div className="flex items-center gap-3">
          <Button variant="secondary" className="px-4" onClick={() => set("targetInterviews", Math.max(1, f.targetInterviews - 1))}>−</Button>
          <span className="w-8 text-center font-serif text-2xl">{f.targetInterviews}</span>
          <Button variant="secondary" className="px-4" onClick={() => set("targetInterviews", Math.min(50, f.targetInterviews + 1))}>+</Button>
        </div>
      </div>
      <div>
        <Label hint="Optional. Used when you add interviews to this goal.">Job description</Label>
        <Textarea rows={6} value={f.jobAdText} onChange={(e) => set("jobAdText", e.target.value)} />
      </div>
      {error && <Notice tone="sand">{error}</Notice>}
      <div className="flex justify-end">
        <Button onClick={create} disabled={busy || !f.title.trim()}>{busy ? "Creating…" : "Create goal"}</Button>
      </div>
    </Card>
  );
}
