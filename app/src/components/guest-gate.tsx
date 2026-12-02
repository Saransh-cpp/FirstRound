import type { ReactNode } from "react";
import { LinkButton } from "./ui";

/**
 * Shows a screen as a preview to visitors without a profile: everything is
 * visible, nothing can be clicked or typed into.
 */
export function GuestGate({ children }: { children: ReactNode }) {
  return (
    <>
      <div className="mb-10 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-line bg-card px-6 py-5">
        <div>
          <div className="font-medium">Create a profile to use this</div>
          <div className="text-sm text-ink-soft">This is a preview. It takes about a minute, and you can delete your profile at any time.</div>
        </div>
        <LinkButton href="/onboarding">Create profile</LinkButton>
      </div>
      <div inert className="select-none opacity-80" aria-label="Preview">
        {children}
      </div>
    </>
  );
}
