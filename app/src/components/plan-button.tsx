"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "./ui";

export function PlanButton({ action, children, variant = "primary" }: { action: string; children: React.ReactNode; variant?: "primary" | "secondary" }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      variant={variant}
      className="w-full"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        await fetch("/api/billing", { method: "POST", body: JSON.stringify({ action }) });
        setBusy(false);
        router.refresh();
      }}
    >
      {children}
    </Button>
  );
}
