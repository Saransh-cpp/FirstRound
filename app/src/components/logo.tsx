import Link from "next/link";

/** The mark is a speech bubble's corner: a rounded square with one sharp corner. */
export function Logo({ href = "/", light }: { href?: string; light?: boolean }) {
  return (
    <Link href={href} className={`inline-flex items-center gap-2 font-display text-[19px] font-semibold tracking-tight ${light ? "text-room-ink" : "text-ink"}`}>
      <span aria-hidden className="h-[18px] w-[18px] rounded-[6px] rounded-bl-[1px] bg-accent shadow-glow" />
      firstround
    </Link>
  );
}
