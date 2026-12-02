import { Footer, SiteHeader } from "@/components/nav";
import { GuestGate } from "@/components/guest-gate";
import { readDB } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Screens that need a profile. Visitors see them as a locked preview. */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  const guest = !readDB().profile.onboarded;
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-12">{guest ? <GuestGate>{children}</GuestGate> : children}</main>
      <Footer />
    </>
  );
}
