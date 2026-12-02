import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

type Variant = "primary" | "secondary" | "ghost" | "quiet";
const variants: Record<Variant, string> = {
  primary: "bg-accent text-white hover:bg-accent-strong disabled:bg-line-strong disabled:text-muted",
  secondary: "bg-card text-ink border border-line-strong hover:border-ink-soft disabled:text-muted",
  ghost: "text-ink-soft hover:text-ink hover:bg-paper-deep",
  quiet: "text-accent hover:text-accent-strong underline-offset-4 hover:underline px-0",
};
const base =
  "inline-flex items-center justify-center gap-2 rounded-full px-5 py-2.5 text-[15px] font-medium transition-colors disabled:cursor-not-allowed";

export function Button({ variant = "primary", className, ...props }: ComponentProps<"button"> & { variant?: Variant }) {
  return <button className={cx(base, variants[variant], className)} {...props} />;
}

export function LinkButton({ variant = "primary", className, ...props }: ComponentProps<typeof Link> & { variant?: Variant }) {
  return <Link className={cx(base, variants[variant], className)} {...props} />;
}

export function Card({ className, ...props }: ComponentProps<"div">) {
  return <div className={cx("rounded-2xl border border-line bg-card p-6", className)} {...props} />;
}

export function PageHeader({ title, description, children }: { title: ReactNode; description?: ReactNode; children?: ReactNode }) {
  return (
    <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
      <div className="max-w-2xl">
        <h1 className="font-serif text-[34px] leading-tight text-ink">{title}</h1>
        {description && <p className="mt-2 text-ink-soft">{description}</p>}
      </div>
      {children}
    </div>
  );
}

export function SectionTitle({ children, hint }: { children: ReactNode; hint?: ReactNode }) {
  return (
    <div className="mb-4">
      <h2 className="font-serif text-[22px] text-ink">{children}</h2>
      {hint && <p className="text-sm text-muted">{hint}</p>}
    </div>
  );
}

export function Label({ children, hint }: { children: ReactNode; hint?: ReactNode }) {
  return (
    <div className="mb-1.5">
      <div className="text-sm font-medium text-ink">{children}</div>
      {hint && <div className="text-sm text-muted">{hint}</div>}
    </div>
  );
}

const field =
  "w-full rounded-xl border border-line-strong bg-card px-3.5 py-2.5 text-[15px] text-ink placeholder:text-muted focus:border-accent focus:outline-none";

export function Input(props: ComponentProps<"input">) {
  return <input {...props} className={cx(field, props.className)} />;
}

export function Textarea(props: ComponentProps<"textarea">) {
  return <textarea {...props} className={cx(field, "leading-relaxed", props.className)} />;
}

export function Select(props: ComponentProps<"select">) {
  return <select {...props} className={cx(field, "appearance-none pr-8", props.className)} />;
}

type Tone = "neutral" | "accent" | "sage" | "sand";
const tones: Record<Tone, string> = {
  neutral: "bg-paper-deep text-ink-soft",
  accent: "bg-accent-soft text-accent-strong",
  sage: "bg-sage-soft text-sage",
  sand: "bg-sand-soft text-sand",
};

export function Badge({ tone = "neutral", className, ...props }: ComponentProps<"span"> & { tone?: Tone }) {
  return <span className={cx("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[13px]", tones[tone], className)} {...props} />;
}

export function Chip({ selected, className, ...props }: ComponentProps<"button"> & { selected?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      className={cx(
        "rounded-full border px-3.5 py-1.5 text-sm transition-colors",
        selected ? "border-accent bg-accent-soft text-accent-strong" : "border-line-strong bg-card text-ink-soft hover:border-ink-soft",
        className,
      )}
      {...props}
    />
  );
}

export function Choice({
  selected,
  title,
  description,
  aside,
  ...props
}: Omit<ComponentProps<"button">, "title"> & { selected?: boolean; title: ReactNode; description?: ReactNode; aside?: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      className={cx(
        "flex w-full items-start justify-between gap-4 rounded-2xl border p-4 text-left transition-colors",
        selected ? "border-accent bg-accent-soft/50" : "border-line bg-card hover:border-line-strong",
      )}
      {...props}
    >
      <div>
        <div className="font-medium text-ink">{title}</div>
        {description && <div className="mt-0.5 text-sm text-ink-soft">{description}</div>}
      </div>
      {aside}
    </button>
  );
}

export const LEVEL_LABEL = ["Not shown yet", "Developing", "Solid", "Strong"];

/** Calm 3-step level indicator. No red, no percentages. */
export function Level({ level, showLabel = true }: { level: number; showLabel?: boolean }) {
  const l = Math.max(0, Math.min(3, level));
  return (
    <span className="inline-flex items-center gap-2">
      <span className="inline-flex gap-1" aria-hidden>
        {[1, 2, 3].map((i) => (
          <span key={i} className={cx("h-2 w-5 rounded-full", i <= l ? (l >= 2 ? "bg-sage" : "bg-sand") : "bg-line")} />
        ))}
      </span>
      {showLabel && <span className="text-sm text-ink-soft">{LEVEL_LABEL[l]}</span>}
    </span>
  );
}

export function Avatar({ name, verified, size = 48 }: { name: string; verified?: boolean; size?: number }) {
  const initials = name
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  const hues = ["#e9ddd2", "#dde5dc", "#e8e0cf", "#e2dde6", "#dbe3e6"];
  const bg = hues[name.length % hues.length];
  return (
    <span
      className="relative inline-flex shrink-0 items-center justify-center rounded-full font-serif text-ink-soft"
      style={{ width: size, height: size, background: bg, fontSize: size * 0.36 }}
      aria-hidden
    >
      {initials}
      {verified && (
        <span className="absolute -right-0.5 -bottom-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-sage text-[10px] text-white ring-2 ring-card">
          ✓
        </span>
      )}
    </span>
  );
}

export function Notice({ children, tone = "neutral" }: { children: ReactNode; tone?: Tone }) {
  return <div className={cx("rounded-xl px-4 py-3 text-sm", tones[tone])}>{children}</div>;
}

export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div>
      <div className="text-sm text-muted">{label}</div>
      <div className="font-serif text-2xl text-ink">{value}</div>
      {hint && <div className="text-xs text-muted">{hint}</div>}
    </div>
  );
}
