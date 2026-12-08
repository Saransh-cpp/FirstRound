"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

/** The one data setting the MVP keeps. */
export function DeleteData({ guest = false }: { guest?: boolean }) {
  const router = useRouter();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!confirm) {
    return (
      <button type="button" className="underline-offset-4 hover:text-ink-soft hover:underline" onClick={() => setConfirm(true)}>
        {guest ? "Delete my data" : "Delete my account and data"}
      </button>
    );
  }
  return (
    <span className="inline-flex flex-wrap items-center justify-center gap-3">
      This deletes {guest ? "" : "your account, "}your CV and every interview. It cannot be undone.
      <button
        type="button"
        disabled={busy}
        className="font-medium text-bad-ink underline-offset-4 hover:underline"
        onClick={async () => {
          setBusy(true);
          await fetch("/api/data", { method: "DELETE" });
          router.replace("/");
          router.refresh();
        }}
      >
        {busy ? "Deleting…" : "Delete everything"}
      </button>
      <button type="button" className="underline-offset-4 hover:underline" onClick={() => setConfirm(false)}>
        Keep it
      </button>
    </span>
  );
}
