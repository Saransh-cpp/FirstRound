import Link from "next/link";
import type { ComponentProps } from "react";

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

type Variant = "primary" | "dark" | "secondary" | "ghost";
const variants: Record<Variant, string> = {
  primary: "bg-accent text-white shadow-glow hover:bg-accent-strong disabled:bg-line-strong disabled:text-muted disabled:shadow-none",
  dark: "bg-ink text-white hover:bg-ink-soft disabled:bg-line-strong disabled:text-muted",
  secondary: "border border-line-strong bg-card text-ink hover:border-ink-soft disabled:text-muted",
  ghost: "text-ink-soft hover:bg-paper-deep hover:text-ink",
};
const base =
  "inline-flex items-center justify-center gap-2 rounded-full px-5 py-2.5 text-[15px] font-medium transition-[background-color,border-color,transform,box-shadow] duration-150 active:scale-[0.98] disabled:cursor-not-allowed disabled:active:scale-100";

export function Button({ variant = "primary", className, ...props }: ComponentProps<"button"> & { variant?: Variant }) {
  return <button className={cx(base, variants[variant], className)} {...props} />;
}

export function LinkButton({ variant = "primary", className, ...props }: ComponentProps<typeof Link> & { variant?: Variant }) {
  return <Link className={cx(base, variants[variant], className)} {...props} />;
}

export function Card({ className, ...props }: ComponentProps<"div">) {
  return <div className={cx("rounded-3xl border border-line bg-card p-6 shadow-card", className)} {...props} />;
}

/** A small uppercase label above a block. */
export function Eyebrow({ className, ...props }: ComponentProps<"div">) {
  return <div className={cx("font-mono text-[11.5px] font-medium uppercase tracking-[0.08em] text-muted", className)} {...props} />;
}

export function Spinner({ className }: { className?: string }) {
  return <span aria-hidden className={cx("inline-block h-4 w-4 animate-spin-slow rounded-full border-2 border-current border-t-transparent", className)} />;
}

const GRADIENTS = [
  "linear-gradient(135deg, #5b5bf6, #9b8cff)",
  "linear-gradient(135deg, #0ea5e9, #5b5bf6)",
  "linear-gradient(135deg, #10b981, #0ea5e9)",
  "linear-gradient(135deg, #f59e0b, #ef6a5b)",
  "linear-gradient(135deg, #8b5cf6, #ec6aa8)",
];

export function Avatar({ name, size = 48 }: { name: string; verified?: boolean; size?: number }) {
  const initials = name
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return (
    <span
      aria-hidden
      className="inline-flex shrink-0 items-center justify-center rounded-full font-display font-semibold text-white"
      style={{ width: size, height: size, fontSize: Math.round(size * 0.36), background: GRADIENTS[name.length % GRADIENTS.length] }}
    >
      {initials}
    </span>
  );
}
