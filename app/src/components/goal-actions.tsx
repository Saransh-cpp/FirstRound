"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Card } from "./ui";

export function GoalStatus({ id, status }: { id: string; status: string }) {
  const router = useRouter();
  const set = async (s: string) => {
    await fetch(`/api/goals/${id}`, { method: "PATCH", body: JSON.stringify({ status: s }) });
    router.refresh();
  };
  if (status !== "active") {
    return <Button variant="secondary" onClick={() => set("active")}>Reopen goal</Button>;
  }
  return (
    <div className="flex gap-2">
      <Button variant="ghost" onClick={() => set("archived")}>Archive</Button>
      <Button variant="secondary" onClick={() => set("achieved")}>Mark as achieved</Button>
    </div>
  );
}

export function LinkInterviews({ goalId, options }: { goalId: string; options: { id: string; label: string }[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  if (!options.length) return null;
  if (!open) return <Button variant="ghost" onClick={() => setOpen(true)}>Count past interviews</Button>;
  return (
    <Card className="mt-4 space-y-3">
      <div className="text-sm text-muted">Choose earlier interviews that count towards this goal.</div>
      {options.map((o) => (
        <label key={o.id} className="flex items-center gap-3 text-[15px]">
          <input type="checkbox" checked={picked.includes(o.id)} onChange={(e) => setPicked(e.target.checked ? [...picked, o.id] : picked.filter((x) => x !== o.id))} />
          {o.label}
        </label>
      ))}
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
        <Button
          disabled={!picked.length}
          onClick={async () => {
            await fetch(`/api/goals/${goalId}/link`, { method: "POST", body: JSON.stringify({ interviewIds: picked }) });
            setOpen(false);
            router.refresh();
          }}
        >
          Add to goal
        </Button>
      </div>
    </Card>
  );
}
