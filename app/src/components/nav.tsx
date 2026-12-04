import Link from "next/link";
import { Logo } from "./logo";
import { NavLinks } from "./nav-links";
import { LinkButton } from "./ui";
import { readDB } from "@/lib/db";
import { planStatus } from "@/lib/entitlements";

/** One header for everyone. Visitors without a profile get "Create profile" instead of plan and settings. */
export function SiteHeader() {
  const db = readDB();
  const guest = !db.profile.onboarded;
  const planText = planStatus(db);
  return (
    <header className="border-b border-line bg-paper/90 backdrop-blur">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-8 gap-y-2 px-6 py-4">
        <Logo href={guest ? "/" : "/home"} />
        <NavLinks />
        <div className="ml-auto flex items-center gap-4 text-sm">
          {guest ? (
            <LinkButton href="/onboarding" className="px-4 py-1.5 text-sm">Create profile</LinkButton>
          ) : (
            <>
              <Link href="/pricing" className="text-ink-soft hover:text-ink">{planText}</Link>
              <Link href="/settings" className="text-ink-soft hover:text-ink">Settings</Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="mt-24 border-t border-line">
      <div className="mx-auto flex max-w-6xl flex-wrap gap-x-6 gap-y-2 px-6 py-8 text-sm text-muted">
        <span>© 2026 Firstround</span>
        <Link href="/models" className="hover:text-ink-soft">Models</Link>
        <Link href="/pricing" className="hover:text-ink-soft">Pricing</Link>
        <Link href="/org/recruiter" className="hover:text-ink-soft">For recruiters</Link>
        <Link href="/org/campus" className="hover:text-ink-soft">For career services</Link>
      </div>
    </footer>
  );
}
