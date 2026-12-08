import { Logo } from "@/components/logo";
import { LinkButton } from "@/components/ui";

export const dynamic = "force-dynamic";

/** The frame around Feedback: the logo, and one way back to Start. */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="wash flex-1">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-6 py-6">
        <Logo />
        <LinkButton href="/" variant="secondary" className="px-4 py-2 text-sm">
          New interview
        </LinkButton>
      </header>
      <main className="mx-auto w-full max-w-3xl px-6 pb-24 pt-4">{children}</main>
    </div>
  );
}
