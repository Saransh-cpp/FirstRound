"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Button, Notice } from "./ui";
import { MicCheck } from "./mic-check";

export function JoinPanel({ id, initialStatus, medium }: { id: string; initialStatus: string; medium: "voice" | "text" }) {
  const router = useRouter();
  const [status, setStatus] = useState(initialStatus);
  const [error, setError] = useState("");
  const [paywall, setPaywall] = useState(false);
  const [joining, setJoining] = useState(false);
  const started = useRef(false);

  useEffect(() => {
    if (status !== "planning" || started.current) return;
    started.current = true;
    fetch(`/api/interviews/${id}/plan`, { method: "POST" })
      .then((r) => r.json())
      .then((d) => {
        if (d.error) setError(d.error);
        else {
          setStatus(d.status);
          router.refresh();
        }
      })
      .catch(() => setError("We couldn't prepare the interview. Please try again."));
  }, [id, status, router]);

  async function join() {
    setJoining(true);
    const res = await fetch(`/api/interviews/${id}/join`, { method: "POST" });
    if (res.status === 402) {
      setPaywall(true);
      setJoining(false);
      return;
    }
    router.push(`/interviews/${id}/room`);
  }

  const ready = status !== "planning";
  return (
    <div className="space-y-5">
      {medium === "voice" && <MicCheck />}
      {paywall ? (
        <Notice>
          You&apos;ve used this week&apos;s free interviews. You can{" "}
          <Link href="/pricing" className="text-accent hover:underline">start a free Pro week</Link>, buy a pack, or{" "}
          <Link href="/contribute" className="text-accent hover:underline">share a real interview</Link> to get one more.
        </Notice>
      ) : (
        <div className="flex flex-wrap items-center gap-4">
          <Button onClick={join} disabled={!ready || joining}>
            {status === "live" ? "Return to interview" : joining ? "Joining…" : "Join when you're ready"}
          </Button>
          <span className="text-sm text-ink-soft">
            {error ? (
              <span className="text-sand">{error}</span>
            ) : ready ? (
              "Your interview is prepared."
            ) : (
              <span className="animate-soft-pulse">Preparing questions for this role…</span>
            )}
          </span>
        </div>
      )}
    </div>
  );
}
