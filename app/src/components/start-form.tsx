"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { primeAudio } from "./room/browser-engine";
import { Button, cx, Spinner } from "./ui";

/**
 * The only form in the app. Two inputs change the interview: the job ad and the CV.
 * Everything else (round, interviewer, format) is fixed on the server.
 */
export function StartForm({
  cv,
  onboarded,
  name: knownName,
  signedIn,
}: {
  cv: { headline: string; name: string } | null;
  onboarded: boolean;
  /** The visitor's name, if we have it. Without it the form asks. */
  name: string;
  /** False for a visitor we don't know yet: they become a guest when they start. */
  signedIn: boolean;
}) {
  const router = useRouter();
  const [job, setJob] = useState("");
  const [name, setName] = useState("");
  const asksName = !knownName;
  const [file, setFile] = useState<File | null>(null);
  const [changing, setChanging] = useState(!cv);
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const picker = useRef<HTMLInputElement>(null);

  const needsCv = changing || !cv;
  const ready = job.trim().length >= 20 && (!needsCv || !!file) && (!asksName || !!name.trim());

  async function post(url: string, init: RequestInit) {
    const res = await fetch(url, init);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Something went wrong. Please try again.");
    return data;
  }

  async function start() {
    // Inside the click: lets the browser play the interviewer's voice later without another tap.
    primeAudio();
    setError("");
    try {
      // Start without an account: a guest, whose data stays with this browser until they create one.
      if (!signedIn) await post("/api/auth/guest", { method: "POST" });
      if (needsCv && file) {
        setBusy("Reading your CV…");
        const form = new FormData();
        form.set("file", file);
        await post("/api/cv", { method: "POST", body: form });
      }
      if (!onboarded || asksName) await post("/api/profile", { method: "PATCH", body: JSON.stringify({ onboarded: true, ...(asksName ? { name: name.trim().slice(0, 80) } : {}) }) });
      setBusy("Reading the job…");
      const { job: parsed } = await post("/api/jobs/analyze", { method: "POST", body: JSON.stringify({ text: job }) });
      setBusy("Setting up your assessment…");
      const { id } = await post("/api/interviews", { method: "POST", body: JSON.stringify({ jobAdText: job, job: parsed, firstRound: true }) });
      router.push(`/interviews/${id}/room`);
    } catch (err) {
      setBusy("");
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    }
  }

  const take = (f?: File | null) => {
    if (f) setFile(f);
  };

  return (
    <div className="rounded-[28px] border border-line bg-card p-3 shadow-lift">
      {asksName && (
        <label className="mb-3 flex items-center gap-4 rounded-[20px] bg-paper px-5 py-3.5 transition-shadow focus-within:shadow-[inset_0_0_0_2px_var(--color-accent)]">
          <span className="shrink-0 text-sm font-medium">Your name</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={80}
            autoComplete="name"
            placeholder="How the interviewer should call you"
            className="block w-full min-w-0 bg-transparent text-[15.5px] text-ink outline-none placeholder:text-muted"
          />
        </label>
      )}
      <label className="block rounded-[20px] bg-paper px-5 pb-3 pt-4 transition-shadow focus-within:shadow-[inset_0_0_0_2px_var(--color-accent)]">
        <span className="block text-sm font-medium">The job</span>
        <textarea
          value={job}
          onChange={(e) => setJob(e.target.value)}
          rows={7}
          placeholder="Paste the job ad here…"
          className="mt-1 block w-full resize-none bg-transparent text-[15.5px] leading-relaxed text-ink outline-none placeholder:text-muted"
        />
      </label>

      <div className="mt-3">
        {needsCv ? (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setOver(true);
            }}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setOver(false);
              take(e.dataTransfer.files?.[0]);
            }}
            className={cx(
              "flex flex-wrap items-center justify-between gap-3 rounded-[20px] border border-dashed px-5 py-4 transition-colors",
              over ? "border-accent bg-accent-soft" : file ? "border-l3/60 bg-l3-soft/50" : "border-line-strong",
            )}
          >
            <div className="min-w-0">
              <div className="text-sm font-medium">Your CV</div>
              <div className="truncate text-sm text-muted">{file ? file.name : "PDF. The interviewer asks about your own projects."}</div>
            </div>
            <div className="flex items-center gap-2">
              {cv && (
                <button
                  type="button"
                  className="px-2 text-sm text-ink-soft hover:text-ink"
                  onClick={() => {
                    setChanging(false);
                    setFile(null);
                  }}
                >
                  Keep the current one
                </button>
              )}
              <Button type="button" variant="secondary" className="px-4 py-2 text-sm" onClick={() => picker.current?.click()}>
                {file ? "Choose another" : "Upload CV"}
              </Button>
            </div>
            <input ref={picker} type="file" accept="application/pdf,.txt,.md" className="sr-only" onChange={(e) => take(e.target.files?.[0])} />
          </div>
        ) : (
          <div className="flex items-center justify-between gap-3 rounded-[20px] border border-line px-5 py-3.5">
            <div className="min-w-0">
              <div className="text-sm font-medium">Your CV</div>
              <div className="truncate text-sm text-muted">{[cv?.name, cv?.headline].filter(Boolean).join(" · ") || "Saved"}</div>
            </div>
            <button type="button" className="text-sm font-medium text-accent hover:text-accent-strong" onClick={() => setChanging(true)}>
              Change
            </button>
          </div>
        )}
      </div>

      {error && (
        <p role="alert" className="mx-2 mt-3 rounded-2xl bg-bad-soft px-4 py-2.5 text-sm text-bad-ink">
          {error}
        </p>
      )}

      <div className="mt-3 flex flex-wrap items-center justify-end gap-3 px-2 pb-1">
        <Button onClick={start} disabled={!ready || !!busy} className="px-6 py-3 text-[16px]">
          {busy ? (
            <>
              <Spinner /> {busy}
            </>
          ) : (
            <>
              Start assessment <span aria-hidden>→</span>
            </>
          )}
        </Button>
      </div>
    </div>
  );
}
