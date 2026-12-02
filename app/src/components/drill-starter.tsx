"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

export function DrillStarter({ competency, fromId }: { competency: string; fromId: string }) {
  const router = useRouter();
  const started = useRef(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    fetch("/api/interviews", { method: "POST", body: JSON.stringify({ fromId, drillCompetency: competency }) })
      .then((r) => r.json())
      .then((d) => (d.id ? router.replace(`/invites/${d.id}`) : setError(d.error ?? "Something went wrong.")));
  }, [competency, fromId, router]);
  return <p className="text-ink-soft">{error || "Setting up a short practice round…"}</p>;
}
