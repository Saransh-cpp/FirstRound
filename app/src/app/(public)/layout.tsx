import { Footer, SiteHeader } from "@/components/nav";

export const dynamic = "force-dynamic";

/** Screens anyone can use: pricing, models, recruiter and career-services pages. */
export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-12">{children}</main>
      <Footer />
    </>
  );
}
