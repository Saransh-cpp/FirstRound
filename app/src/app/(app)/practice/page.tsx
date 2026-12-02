import { creditBalance, profileReady, readDB } from "@/lib/db";
import { canUseLoops, freeSessionsLeft, subscriptionActive } from "@/lib/entitlements";
import { PracticeWizard } from "@/components/practice-wizard";
import { DrillStarter } from "@/components/drill-starter";
import { Card, LinkButton } from "@/components/ui";
import { SAMPLE_JOBS } from "@/lib/samples";

export default async function Practice(props: PageProps<"/practice">) {
  const sp = await props.searchParams;
  const db = readDB();
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);

  // Interviews need a CV and background first.
  if (db.profile.onboarded && !profileReady(db)) {
    return (
      <Card className="mx-auto max-w-xl space-y-4">
        <h1 className="font-serif text-2xl">Add your CV and background first</h1>
        <p className="text-[15px] text-ink-soft">Your interviewer uses them to ask about your own projects and experience, the way a real interviewer would.</p>
        <ul className="space-y-1 text-[15px]">
          <li className={db.profile.cv ? "text-sage" : "text-ink-soft"}>{db.profile.cv ? "✓" : "○"} Your CV</li>
          <li className={db.profile.background ? "text-sage" : "text-ink-soft"}>{db.profile.background ? "✓" : "○"} Your background (LinkedIn or a short summary)</li>
        </ul>
        <LinkButton href="/onboarding">Complete your profile</LinkButton>
      </Card>
    );
  }

  const drill = one("drill");
  const from = one("from");
  if (drill && from && db.interviews[from]) {
    return <DrillStarter competency={drill} fromId={from} />;
  }
  const goal = one("goal") ? db.goals[one("goal")!] : undefined;
  const sample = SAMPLE_JOBS.find((s) => s.company === one("company"));
  const goals = Object.values(db.goals)
    .filter((g) => g.status === "active")
    .map((g) => ({ id: g.id, title: g.title }));
  return (
    <PracticeWizard
      initialText={goal?.jobAdText ?? sample?.text ?? ""}
      samples={SAMPLE_JOBS}
      canLoop={canUseLoops(db)}
      paid={subscriptionActive(db) || creditBalance(db) > 0}
      freeLeft={freeSessionsLeft(db)}
      goals={goals}
      initialGoalId={goal?.id}
      initialFocus={one("focus") ? [one("focus")!] : []}
    />
  );
}
