import { PageHeader } from "@/components/ui";
import { GoalForm } from "@/components/goal-form";
import { COMPANIES } from "@/lib/companies";

export default function NewGoal() {
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="New goal" description="Name what you're working towards. Add interviews to it and your progress is tracked automatically." />
      <GoalForm companies={COMPANIES.map((c) => c.name)} />
    </div>
  );
}
