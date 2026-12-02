import Link from "next/link";

export function Logo({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="font-serif text-[22px] tracking-tight text-ink">
      first<span className="italic text-accent">round</span>
    </Link>
  );
}
