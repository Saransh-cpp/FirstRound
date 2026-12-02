"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { cx } from "./ui";

/** Shown while the coach writes the report; refreshes the page when ready. */
export function ReportWaiter({ id }: { id: string }) {
  const router = useRouter();
  const steps = ["Reading the transcript", "Going through each area", "Writing your feedback"];
  const [i, setI] = useState(0);
  useEffect(() => {
    const s = setInterval(() => setI((x) => Math.min(steps.length - 1, x + 1)), 6000);
    const poll = setInterval(async () => {
      const r = await fetch(`/api/interviews/${id}/state`, { cache: "no-store" });
      const d = await r.json();
      if (d.hasReport || d.reportError || d.status === "done") router.refresh();
    }, 2500);
    return () => {
      clearInterval(s);
      clearInterval(poll);
    };
  }, [id, router, steps.length]);
  return (
    <div className="mx-auto max-w-md py-20 text-center">
      <div className="font-serif text-2xl">Preparing your feedback</div>
      <p className="mt-2 text-ink-soft">This usually takes under a minute.</p>
      <ol className="mt-8 space-y-2 text-left">
        {steps.map((s, k) => (
          <li key={s} className={cx("flex items-center gap-3 text-[15px]", k <= i ? "text-ink" : "text-muted")}>
            <span className={cx("h-2 w-2 rounded-full", k < i ? "bg-sage" : k === i ? "bg-accent animate-soft-pulse" : "bg-line-strong")} />
            {s}
          </li>
        ))}
      </ol>
    </div>
  );
}

export function Rating({ id, initial }: { id: string; initial?: number }) {
  const [value, setValue] = useState(initial ?? 0);
  async function rate(v: number) {
    setValue(v);
    await fetch(`/api/interviews/${id}/feedback`, { method: "POST", body: JSON.stringify({ rating: v }) });
  }
  return (
    <div className="flex flex-wrap items-center gap-3">
      <span className="text-[15px] text-ink-soft">How useful was this interview?</span>
      <div className="flex gap-1">
        {[1, 2, 3, 4, 5].map((v) => (
          <button
            key={v}
            onClick={() => rate(v)}
            aria-label={`${v} of 5`}
            className={cx("h-9 w-9 rounded-full border text-sm", v <= value ? "border-accent bg-accent-soft text-accent-strong" : "border-line-strong text-muted hover:border-ink-soft")}
          >
            {v}
          </button>
        ))}
      </div>
      {value > 0 && <span className="text-sm text-muted">Thank you.</span>}
    </div>
  );
}

export function FollowupVote({ id, turnId, initial }: { id: string; turnId: string; initial?: 1 | -1 }) {
  const [v, setV] = useState<1 | -1 | undefined>(initial);
  async function vote(x: 1 | -1) {
    setV(x);
    await fetch(`/api/interviews/${id}/feedback`, { method: "POST", body: JSON.stringify({ turnId, value: x }) });
  }
  return (
    <span className="ml-2 inline-flex gap-1 align-middle text-xs">
      <button onClick={() => vote(1)} className={cx("rounded-full px-2 py-0.5", v === 1 ? "bg-sage-soft text-sage" : "text-muted hover:text-ink-soft")}>
        Good question
      </button>
      <button onClick={() => vote(-1)} className={cx("rounded-full px-2 py-0.5", v === -1 ? "bg-sand-soft text-sand" : "text-muted hover:text-ink-soft")}>
        Not useful
      </button>
    </span>
  );
}
