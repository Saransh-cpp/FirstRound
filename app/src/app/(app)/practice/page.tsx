import { readDB } from "@/lib/db";
import { canUseLoops, freeSessionsLeft, subscriptionActive } from "@/lib/entitlements";
import { creditBalance } from "@/lib/db";
import { PracticeWizard } from "@/components/practice-wizard";
import { DrillStarter } from "@/components/drill-starter";
import { SAMPLE_JOBS } from "@/lib/samples";

export default async function Practice(props: PageProps<"/practice">) {
  const sp = await props.searchParams;
  const db = readDB();
  const drill = typeof sp.drill === "string" ? sp.drill : undefined;
  const from = typeof sp.from === "string" ? sp.from : undefined;
  if (drill && from && db.interviews[from]) {
    return <DrillStarter competency={drill} fromId={from} />;
  }
  const company = typeof sp.company === "string" ? sp.company : undefined;
  const sample = SAMPLE_JOBS.find((s) => s.company === company);
  return (
    <PracticeWizard
      initialText={sample?.text ?? ""}
      samples={SAMPLE_JOBS}
      canLoop={canUseLoops(db)}
      paid={subscriptionActive(db) || creditBalance(db) > 0}
      freeLeft={freeSessionsLeft(db)}
    />
  );
}
