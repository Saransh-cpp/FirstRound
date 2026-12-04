import { profileReady, readDB } from "@/lib/db";
import { canUseLoops, needsPlan } from "@/lib/entitlements";
import { ChoosePlan } from "@/components/choose-plan";
import { PracticeWizard, type WizardStart } from "@/components/practice-wizard";
import { DrillStarter } from "@/components/drill-starter";
import { Card, LinkButton } from "@/components/ui";
import { companyFor, findCompany, guideFor, interviewersFor, jobAdFor, jobFromGuide, matchRole } from "@/lib/companies";
import type { Company, RoleGuide } from "@/lib/types";

/** A spread of guides offered as starting points. */
const EXAMPLES = ["northwind/backend-intern", "alder/qt-intern", "meridian/ba-graduate", "quanta/junior-ds", "fjord/pm-intern", "lakeview/embedded"];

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

  // After the free week: buy interviews or subscribe before setting up a new one.
  if (needsPlan(db)) return <ChoosePlan className="mx-auto max-w-3xl" />;

  const drill = one("drill");
  const from = one("from");
  if (drill && from && db.interviews[from]) {
    return <DrillStarter competency={drill} fromId={from} />;
  }
  const goal = one("goal") ? db.goals[one("goal")!] : undefined;

  // Start from a company guide: from Explore (?company=&role=&round=), or a goal at a company we have a guide for.
  const company = one("company");
  let guide: { company: Company; role: RoleGuide } | undefined =
    guideFor(company, one("role")) ?? (companyFor(company)?.roles.length === 1 ? { company: companyFor(company)!, role: companyFor(company)!.roles[0] } : undefined);
  if (!guide && goal && !goal.jobAdText) {
    const c = findCompany(goal.company);
    const role = c ? matchRole(c, goal.role, goal.field) : undefined;
    if (c && role) guide = { company: c, role };
  }
  const start: WizardStart = guide
    ? {
        text: jobAdFor(guide.company, guide.role),
        guideKey: `${guide.company.slug}/${guide.role.id}`,
        job: jobFromGuide(guide.company, guide.role),
        personas: interviewersFor(Object.values(db.personas), guide.company.slug),
        roundId: one("round"),
      }
    : { text: goal?.jobAdText ?? "", company: goal?.company, role: goal?.role };

  const examples = EXAMPLES.map((key) => {
    const [slug, roleId] = key.split("/");
    const g = guideFor(slug, roleId)!;
    return { key, label: `${g.role.title} · ${g.company.name}`, text: jobAdFor(g.company, g.role), company: g.company.name, role: g.role.title };
  });
  const goals = Object.values(db.goals)
    .filter((g) => g.status === "active")
    .map((g) => ({ id: g.id, title: g.title }));
  return (
    <PracticeWizard
      key={`${start.guideKey ?? goal?.id ?? "blank"}:${start.roundId ?? ""}`}
      start={start}
      examples={examples}
      canLoop={canUseLoops(db)}
      goals={goals}
      initialGoalId={goal?.id}
      initialFocus={one("focus") ? [one("focus")!] : []}
    />
  );
}
