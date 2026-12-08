import Link from "next/link";
import { Logo } from "@/components/logo";
import { StartForm } from "@/components/start-form";
import { DeleteData } from "@/components/delete-data";
import { AssessChip, ScoreChip } from "@/components/grade-ui";
import { Eyebrow } from "@/components/ui";
import { visitor } from "@/lib/accounts";
import { AccountLink, SignOut } from "@/components/auth-form";
import { fieldCompetencies } from "@/lib/fields";
import { scoreOf } from "@/lib/grade";
import { fmtDate } from "@/lib/view";
import type { Interview } from "@/lib/types";

export const dynamic = "force-dynamic";

function titleOf(iv: Interview) {
  if (iv.kind === "assessment") return `Assessment: ${iv.job.title}`;
  if (!iv.drillCompetency) return iv.job.title;
  const area = fieldCompetencies(iv.job.field).find((c) => c.id === iv.drillCompetency)?.label ?? iv.drillCompetency.replace(/_/g, " ");
  return `Practice round: ${area}`;
}

/**
 * The whole app starts here: the job, the CV (asked once), and past interviews.
 * Nobody has to sign in first. A visitor without an account sees the same page with nothing stored yet, and
 * becomes a guest when they start their first interview (see StartForm). The account comes at the feedback.
 */
export default async function Start() {
  const who = await visitor();
  const db = who?.db;
  const guest = !who || !!who.account.guest;
  const all = Object.values(db?.interviews ?? {}).sort((a, b) => (b.endedAt ?? b.createdAt).localeCompare(a.endedAt ?? a.createdAt));
  const shown = all.filter((iv) => iv.report || iv.assess?.result || iv.status === "live" || iv.status === "grading").slice(0, 8);
  const cv = db?.profile.cv;
  const name = (who && !who.account.guest ? who.account.name : "") || db?.profile.name || "";

  return (
    <div className="wash flex-1">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-6 py-6">
        <Logo />
        {guest ? <AccountLink /> : <SignOut name={who.account.name} />}
      </header>

      <main className="mx-auto w-full max-w-5xl px-6 pb-24">
        <section className="mx-auto max-w-2xl pt-8 text-center sm:pt-14">
          <h1 className="text-[40px] font-semibold leading-[1.05] sm:text-[52px]">
            Practise the interview for the job <span className="text-accent">you applied to</span>
          </h1>
          <p className="mx-auto mt-5 max-w-xl text-[17px] text-ink-soft">
            Paste the job ad. An AI interviewer asks you what a first-round interviewer would, out loud, and you get graded feedback.
          </p>
        </section>

        <section className="mx-auto mt-10 max-w-2xl animate-fade-in">
          <StartForm cv={cv ? { headline: cv.headline, name: name || cv.name } : null} onboarded={!!db?.profile.onboarded} name={name} signedIn={!!who} />
        </section>

        {shown.length > 0 && (
          <section className="mx-auto mt-16 max-w-2xl">
            <Eyebrow>Past interviews</Eyebrow>
            <ul className="mt-3 overflow-hidden rounded-3xl border border-line bg-card shadow-card">
              {shown.map((iv) => {
                // A guest's feedback, the score included, waits behind the account.
                const score = iv.report && !guest ? scoreOf(iv.report) : null;
                const result = guest ? undefined : iv.assess?.result;
                const done = !!iv.report || !!iv.assess?.result;
                return (
                  <li key={iv.id} className="border-t border-line first:border-t-0">
                    <Link
                      href={done || iv.status === "grading" ? `/interviews/${iv.id}/report` : `/interviews/${iv.id}/room`}
                      className="flex items-center justify-between gap-4 px-5 py-4 transition-colors hover:bg-paper"
                    >
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{titleOf(iv)}</span>
                        <span className="block truncate text-sm text-muted">
                          {iv.job.company} · {fmtDate(iv.endedAt ?? iv.createdAt)}
                        </span>
                      </span>
                      {result ? (
                        <AssessChip score={result.overall} />
                      ) : score ? (
                        <ScoreChip total={score.total} max={score.max} readiness={score.readiness} />
                      ) : (
                        <span className="rounded-full bg-accent-soft px-2.5 py-1 text-[12.5px] font-medium text-accent-strong">
                          {done ? (iv.assess?.result ? "Unlock your result" : "Unlock your feedback") : iv.status === "grading" ? "Feedback on its way" : "Continue"}
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {who && (
          <footer className="mx-auto mt-16 max-w-2xl text-center text-sm text-muted">
            <DeleteData guest={guest} />
          </footer>
        )}
      </main>
    </div>
  );
}
