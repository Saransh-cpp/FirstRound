"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "./ui";

export function CommitteeButton({ id }: { id: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      variant="secondary"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        await fetch(`/api/loops/${id}/committee`, { method: "POST" });
        setBusy(false);
        router.refresh();
      }}
    >
      {busy ? "Writing the debrief…" : "Debrief now"}
    </Button>
  );
}
