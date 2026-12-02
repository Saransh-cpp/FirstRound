import Link from "next/link";
import { Logo } from "@/components/logo";
import { Footer } from "@/components/nav";
import { Avatar, Badge, LinkButton } from "@/components/ui";
import { readDB } from "@/lib/db";
import { FIELDS } from "@/lib/fields";
import { FIELD_IDS } from "@/lib/types";

export const dynamic = "force-dynamic";

export default function Landing() {
  const onboarded = readDB().profile.onboarded;
  const start = onboarded ? "/home" : "/onboarding";
  return (
    <>
      <header className="mx-auto flex w-full max-w-6xl items-center gap-6 px-6 py-6">
        <Logo />
        <nav className="ml-auto flex items-center gap-6 text-[15px] text-ink-soft">
          <Link href="/pricing" className="hover:text-ink">Pricing</Link>
          <Link href="/models" className="hover:text-ink">Models</Link>
          <Link href={start} className="hover:text-ink">{onboarded ? "Open app" : "Sign in"}</Link>
        </nav>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-6">
        <section className="grid items-center gap-12 py-16 md:grid-cols-[1.1fr_1fr] md:py-24">
          <div>
            <h1 className="font-serif text-[44px] leading-[1.1] text-ink md:text-[54px]">
              Practice interviews for the job you <span className="italic">applied</span> to.
            </h1>
            <p className="mt-6 max-w-xl text-lg text-ink-soft">
              Paste the job description, look up who will interview you, and practise out loud. Afterwards you get calm,
              specific feedback based on what you actually said.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <LinkButton href={start}>Start practising</LinkButton>
              <LinkButton href="#how" variant="ghost">How it works</LinkButton>
            </div>
            <p className="mt-4 text-sm text-muted">Untimed by default, or timed like the real thing.</p>
          </div>

          {/* Static preview of an interview invitation */}
          <div className="rounded-3xl border border-line bg-card p-7 shadow-[0_1px_0_rgba(0,0,0,0.02)]">
            <div className="text-sm text-muted">Interview invitation</div>
            <div className="mt-1 font-serif text-2xl">Software Engineer Intern, Backend</div>
            <div className="text-ink-soft">Northwind Payments · Zurich</div>
            <div className="mt-6 flex items-center gap-4 rounded-2xl bg-paper p-4">
              <Avatar name="Lena Moser" size={52} />
              <div>
                <div className="font-medium">Lena Moser <Badge className="ml-1">AI interviewer</Badge></div>
                <div className="text-sm text-ink-soft">Senior Backend Engineer · Payments platform</div>
                <div className="mt-1 text-sm text-muted">Calm · asks about trade-offs</div>
              </div>
            </div>
            <ol className="mt-6 space-y-2 text-[15px] text-ink-soft">
              {["Introduction", "Your background", "Technical", "Behavioural", "Your questions"].map((s, i) => (
                <li key={s} className="flex items-center gap-3">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-paper-deep text-xs text-muted">{i + 1}</span>
                  {s}
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="how" className="border-t border-line py-16">
          <h2 className="font-serif text-3xl">How it works</h2>
          <div className="mt-8 grid gap-8 md:grid-cols-3">
            {[
              ["Paste the job", "We read the description and pick the interviewer model for that field: software, data, consulting, finance and more."],
              ["Meet your interviewer", "See who you will talk to, how they interview, and what they tend to ask about, like you would before a real interview."],
              ["Review your feedback", "Strengths first, then up to three things to work on, each linked to what you said. Practise any of them again in a few minutes."],
            ].map(([t, d], i) => (
              <div key={t}>
                <div className="text-sm text-muted">Step {i + 1}</div>
                <div className="mt-1 text-lg font-medium">{t}</div>
                <p className="mt-2 text-ink-soft">{d}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="border-t border-line py-16">
          <div className="grid gap-12 md:grid-cols-2">
            <div>
              <h2 className="font-serif text-3xl">An interviewer for each field</h2>
              <p className="mt-3 text-ink-soft">
                Each field has its own Firstround model, question bank and rubric. Questions come from recent, dated interview reports.
              </p>
              <Link href="/models" className="mt-4 inline-block text-accent hover:underline">About our models</Link>
            </div>
            <ul className="grid grid-cols-2 gap-3">
              {FIELD_IDS.map((f) => (
                <li key={f} className="rounded-xl border border-line bg-card px-4 py-3 text-[15px]">
                  {FIELDS[f].label}
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="border-t border-line py-16">
          <h2 className="font-serif text-3xl">Timing and feedback</h2>
          <div className="mt-8 grid gap-8 md:grid-cols-3">
            {[
              ["Timed or untimed", "Practise at your own pace, or choose a fixed time limit with a visible clock, like the real interview."],
              ["Clear before the clock starts", "Untimed interviews can be paused. Timed ones can't, so you get a clear warning and confirm before the clock starts. Nothing is used until then."],
              ["Kind feedback", "Specific and honest, never a single score."],
            ].map(([t, d]) => (
              <div key={t}>
                <div className="font-medium">{t}</div>
                <p className="mt-1 text-ink-soft">{d}</p>
              </div>
            ))}
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
