"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, cx, Spinner } from "./ui";

/** Shown while the feedback is written; refreshes the page when it is ready. */
export function ReportWaiter({ id, assessment }: { id: string; assessment?: boolean }) {
  const router = useRouter();
  const steps = assessment
    ? ["Reading the transcript", "Checking each answer against its criteria", "Adding up your score"]
    : ["Reading the transcript", "Grading each area", "Comparing with your past interviews"];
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
    <div className="mx-auto max-w-md py-24 text-center">
      <h1 className="text-[28px] font-semibold">{assessment ? "Scoring your assessment" : "Preparing your feedback"}</h1>
      <p className="mt-2 text-ink-soft">This usually takes under a minute.</p>
      <ol className="mx-auto mt-8 inline-block space-y-3 text-left">
        {steps.map((s, k) => (
          <li key={s} className={cx("flex items-center gap-3 text-[15px]", k <= i ? "text-ink" : "text-muted")}>
            {k < i ? (
              <span aria-hidden className="flex h-5 w-5 items-center justify-center rounded-full bg-l3 text-[12px] font-bold text-white">✓</span>
            ) : k === i ? (
              <Spinner className="h-5 w-5 text-accent" />
            ) : (
              <span aria-hidden className="h-5 w-5 rounded-full border-2 border-line-strong" />
            )}
            {s}
          </li>
        ))}
      </ol>
    </div>
  );
}

/** The MVP's own measurement: was this interview useful? */
export function Rating({ id, initial }: { id: string; initial?: number }) {
  const [value, setValue] = useState(initial ?? 0);
  async function rate(v: number) {
    setValue(v);
    await fetch(`/api/interviews/${id}/feedback`, { method: "POST", body: JSON.stringify({ rating: v }) });
  }
  return (
    <div className="flex flex-wrap items-center gap-3">
      <span className="text-[15px] text-ink-soft">How useful was this interview?</span>
      <div className="flex gap-1.5">
        {[1, 2, 3, 4, 5].map((v) => (
          <button
            key={v}
            onClick={() => rate(v)}
            aria-label={`${v} of 5`}
            aria-pressed={v === value}
            className={cx(
              "h-9 w-9 rounded-full border font-mono text-sm transition-colors",
              v <= value ? "border-accent bg-accent text-white" : "border-line-strong text-muted hover:border-ink-soft hover:text-ink",
            )}
          >
            {v}
          </button>
        ))}
      </div>
      {value > 0 && <span className="text-sm text-muted">Thank you.</span>}
    </div>
  );
}

/** Starts a three-question round on one area, in the same interview screen. */
export function PractiseButton({ fromId, area }: { fromId: string; area: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function go() {
    setBusy(true);
    setError("");
    const res = await fetch("/api/interviews", { method: "POST", body: JSON.stringify({ fromId, drillCompetency: area }) });
    const d = await res.json().catch(() => ({}));
    if (d.id) return router.push(`/interviews/${d.id}/room`);
    setBusy(false);
    setError(d.error ?? "Something went wrong. Please try again.");
  }
  return (
    <div>
      <Button variant="dark" className="px-4 py-2 text-sm" onClick={go} disabled={busy}>
        {busy ? (
          <>
            <Spinner /> Setting up…
          </>
        ) : (
          "Practise aloud · 5 min"
        )}
      </Button>
      {error && <p className="mt-2 text-sm text-bad-ink">{error}</p>}
    </div>
  );
}
