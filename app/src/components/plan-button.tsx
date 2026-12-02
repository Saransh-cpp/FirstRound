"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, LinkButton } from "./ui";

export function PlanButton({
  action,
  children,
  variant = "primary",
  guest = false,
}: {
  action: string;
  children: React.ReactNode;
  variant?: "primary" | "secondary";
  guest?: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  if (guest) {
    return (
      <LinkButton href="/onboarding" variant={variant} className="w-full">
        Create profile first
      </LinkButton>
    );
  }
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
