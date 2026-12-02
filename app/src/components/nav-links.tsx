"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cx } from "./ui";

const LINKS = [
  { href: "/home", label: "Home" },
  { href: "/practice", label: "Practice" },
  { href: "/explore", label: "Explore" },
  { href: "/progress", label: "Progress" },
  { href: "/contribute", label: "Share an interview" },
  { href: "/pricing", label: "Pricing" },
  { href: "/models", label: "Models" },
];

export function NavLinks() {
  const path = usePathname();
  return (
    <nav className="flex flex-wrap gap-x-5 gap-y-1 text-[15px]">
      {LINKS.map((l) => {
        const active = path === l.href || path.startsWith(`${l.href}/`);
        return (
          <Link key={l.href} href={l.href} aria-current={active ? "page" : undefined} className={cx(active ? "text-ink" : "text-ink-soft hover:text-ink")}>
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}
