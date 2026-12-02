"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Card, Chip, Label } from "./ui";
import type { HomeConfig } from "@/lib/types";

const CARD_LABELS: Record<keyof HomeConfig["cards"], string> = {
  goals: "Goals",
  week: "This week",
  next: "Practise next",
  recent: "Latest feedback",
  past: "Past interviews",
};

/** Lets the candidate configure Home: weekly target, what to practise next, which sections show. */
export function HomeCustomize({ home, options }: { home: HomeConfig; options: { id: string; label: string; field: string }[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [h, setH] = useState(home);
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    await fetch("/api/profile", { method: "PATCH", body: JSON.stringify({ home: h }) });
    setBusy(false);
    setOpen(false);
    router.refresh();
  }

  if (!open) {
    return (
      <Button variant="ghost" onClick={() => setOpen(true)}>
        Customize
      </Button>
    );
  }
  return (
    <div className="fixed inset-0 z-20 flex justify-end bg-ink/20" onClick={() => setOpen(false)}>
      <Card className="h-full w-full max-w-md overflow-y-auto rounded-none rounded-l-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="font-serif text-2xl">Customize Home</div>
        <p className="mt-1 text-sm text-ink-soft">Set your targets. Progress is tracked automatically from your interviews.</p>

        <div className="mt-8">
          <Label hint="Practice interviews per week.">Weekly target</Label>
          <div className="flex items-center gap-3">
            <Button variant="secondary" className="px-4" onClick={() => setH({ ...h, weeklyTarget: Math.max(1, h.weeklyTarget - 1) })}>−</Button>
            <span className="w-8 text-center font-serif text-2xl">{h.weeklyTarget}</span>
            <Button variant="secondary" className="px-4" onClick={() => setH({ ...h, weeklyTarget: Math.min(14, h.weeklyTarget + 1) })}>+</Button>
          </div>
        </div>

        <div className="mt-8">
          <Label hint="Areas you want to work on. Home shows how each one develops.">Practise next</Label>
          <div className="flex flex-wrap gap-2">
            {options.map((o) => (
              <Chip
                key={o.id}
                selected={h.practiceNext.includes(o.id)}
                onClick={() =>
                  setH({ ...h, practiceNext: h.practiceNext.includes(o.id) ? h.practiceNext.filter((x) => x !== o.id) : [...h.practiceNext, o.id] })
                }
              >
                {o.label}
              </Chip>
            ))}
          </div>
        </div>

        <div className="mt-8">
          <Label>Show on Home</Label>
          <div className="space-y-2">
            {(Object.keys(CARD_LABELS) as (keyof HomeConfig["cards"])[]).map((k) => (
              <label key={k} className="flex items-center gap-3 text-[15px]">
                <input type="checkbox" checked={h.cards[k]} onChange={(e) => setH({ ...h, cards: { ...h.cards, [k]: e.target.checked } })} />
                {CARD_LABELS[k]}
              </label>
            ))}
          </div>
        </div>

        <div className="mt-10 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
          <Button onClick={save} disabled={busy}>{busy ? "Saving…" : "Save"}</Button>
        </div>
      </Card>
    </div>
  );
}
