import type { ReactNode } from "react";
import { AuthForm } from "./auth-form";
import { Logo } from "./logo";

/**
 * A guest's feedback is ready but stays out of reach until they create an account (or sign in to theirs).
 * The feedback itself fills the page behind the form, blurred beyond reading: it shows there is something to
 * unlock. The form sits in a layer over the whole window, which blurs the page's header too. The feedback is
 * inert and hidden from screen readers. The blur is only visual: the text is in the page.
 */
export function GuestGate({ id, name, assessment, children }: { id: string; name: string; assessment: boolean; children: ReactNode }) {
  const points = assessment
    ? ["Your score out of 100, part by part", "For each question: what you covered and what was missing", "The three habits to work on first"]
    : ["Your grade, area by area", "What went well and what to change", "Exercises for the areas that need work"];
  return (
    <>
      <div aria-hidden inert className="pointer-events-none select-none blur-[14px] saturate-[1.15]">
        {children}
      </div>
      <div className="fixed inset-0 z-40 flex animate-fade-in flex-col overflow-y-auto bg-paper/25 backdrop-blur-[6px]">
        <div className="mx-auto w-full max-w-5xl px-6 py-6">
          <Logo />
        </div>
        <div className="mx-auto my-auto w-full max-w-md px-4 pb-16 pt-2">
        <div className="rounded-[28px] border border-line bg-card px-6 py-8 text-center shadow-lift sm:px-8">
          <span aria-hidden className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-l3 text-[22px] font-bold text-white">
            ✓
          </span>
          <h1 className="mt-5 text-[30px] font-semibold leading-tight">{assessment ? "Your result is ready" : "Your feedback is ready"}</h1>
          <p className="mt-2 text-ink-soft">
            Create an account to see it. Your {assessment ? "assessment" : "interview"} is saved with it, so next time you see what improved.
          </p>
          <ul className="mx-auto mt-6 inline-block space-y-2 text-left text-[15px] text-ink-soft">
            {points.map((x) => (
              <li key={x} className="flex items-start gap-2.5">
                <span aria-hidden className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                {x}
              </li>
            ))}
          </ul>
          <AuthForm initialName={name} next={`/interviews/${id}/report`} className="mt-7" />
        </div>
        </div>
      </div>
    </>
  );
}
