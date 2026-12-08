"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button, cx, Spinner } from "./ui";

const field =
  "block w-full rounded-2xl bg-paper px-4 pb-2.5 pt-2 text-[15.5px] text-ink outline-none transition-shadow placeholder:text-muted focus:shadow-[inset_0_0_0_2px_var(--color-accent)]";

/**
 * Create an account, or sign in to one.
 * `next`: where to go afterwards (the Start page by default; the feedback page when the account unlocks it).
 */
export function AuthForm({ initialName = "", next = "/", className }: { initialName?: string; next?: string; className?: string }) {
  const router = useRouter();
  const [mode, setMode] = useState<"signup" | "login">("signup");
  const [name, setName] = useState(initialName);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const signup = mode === "signup";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/auth/${signup ? "signup" : "login"}`, { method: "POST", body: JSON.stringify({ name, email, password }) });
      const d = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(d.error || "That didn't work. Try again.");
      router.replace(next);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error && err.message !== "Failed to fetch" ? err.message : "We can't reach the server. Check your connection.");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className={cx("animate-fade-in rounded-[28px] border border-line bg-card p-3 text-left shadow-lift", className ?? "mt-8")}>
      <div role="tablist" aria-label="Account" className="grid grid-cols-2 gap-1 rounded-[20px] bg-paper p-1 text-sm font-medium">
        {(["signup", "login"] as const).map((m) => (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={mode === m}
            onClick={() => {
              setMode(m);
              setError("");
            }}
            className={cx("rounded-2xl px-3 py-2 transition-colors", mode === m ? "bg-card text-ink shadow-card" : "text-muted hover:text-ink-soft")}
          >
            {m === "signup" ? "Create account" : "Sign in"}
          </button>
        ))}
      </div>

      <div className="mt-3 space-y-2">
        {signup && (
          <label className="block">
            <span className="sr-only">Your name</span>
            <input className={field} value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" autoComplete="name" required maxLength={80} />
          </label>
        )}
        <label className="block">
          <span className="sr-only">Email</span>
          <input className={field} type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" autoComplete="email" required />
        </label>
        <label className="block">
          <span className="sr-only">Password</span>
          <input
            className={field}
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={signup ? "Password (at least 8 characters)" : "Password"}
            autoComplete={signup ? "new-password" : "current-password"}
            required
            minLength={signup ? 8 : undefined}
          />
        </label>
      </div>

      {error && (
        <p role="alert" className="mt-3 rounded-2xl bg-bad-soft px-4 py-2.5 text-sm text-bad-ink">
          {error}
        </p>
      )}

      <Button type="submit" disabled={busy} className="mt-3 w-full justify-center">
        {busy && <Spinner />}
        {signup ? "Create account" : "Sign in"}
      </Button>
    </form>
  );
}

/** For a visitor without an account, in the Start page's header: the way to sign in or create one. */
export function AccountLink() {
  return (
    <Link
      href="/login"
      aria-label="Sign in or create an account"
      title="Sign in or create an account"
      className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-line bg-card text-ink-soft shadow-card transition-colors hover:bg-paper hover:text-ink"
    >
      <svg aria-hidden width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="8.5" r="3.75" />
        <path d="M4.75 19.5c1.2-3.2 4-4.75 7.25-4.75s6.05 1.55 7.25 4.75" />
      </svg>
    </Link>
  );
}

/** The signed-in name and the way out, in the Start page's header. */
export function SignOut({ name }: { name: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <div className="flex items-center gap-3 text-sm text-ink-soft">
      <span className="max-w-40 truncate">{name}</span>
      <button
        type="button"
        disabled={busy}
        className="rounded-full border border-line bg-card px-3.5 py-1.5 font-medium text-ink shadow-card transition-colors hover:bg-paper"
        onClick={async () => {
          setBusy(true);
          await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
          router.replace("/");
          router.refresh();
        }}
      >
        Sign out
      </button>
    </div>
  );
}
