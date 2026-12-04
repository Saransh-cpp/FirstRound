import Link from "next/link";
import { Badge, Card, LinkButton, PageHeader, SectionTitle } from "@/components/ui";
import { PlanButton } from "@/components/plan-button";
import { creditBalance, readDB } from "@/lib/db";
import { PRICES, subscriptionActive, TRIAL_DAYS, trialDaysLeft } from "@/lib/entitlements";

const TIERS = [
  {
    id: "trial",
    name: "Free week",
    price: "CHF 0",
    note: `for ${TRIAL_DAYS} days, no card needed`,
    features: ["Everything in Pro", "Starts when you create your profile", "Your reports stay after the week"],
  },
  {
    id: "pack",
    name: `${PRICES.pack.interviews} interviews`,
    price: `CHF ${PRICES.pack.chf}`,
    note: "no expiry",
    features: ["Any round, length and field", "Full feedback and drills", "Interviewer twins", "Good for one application"],
  },
  {
    id: "pro",
    name: "Pro",
    price: `CHF ${PRICES.pro.chf}`,
    note: "per month, cancel any time",
    features: ["Unlimited practice (fair use)", "The whole hiring process, with a debrief", "Progress over time and drills", "Coding and case workspaces"],
  },
];

export default function Pricing() {
  const db = readDB();
  const days = trialDaysLeft(db);
  const credits = creditBalance(db);
  const pro = subscriptionActive(db);
  const guest = !db.profile.onboarded;

  return (
    <div className="space-y-12">
      <PageHeader
        title="Plans"
        description={`Your first ${TRIAL_DAYS} days are free, with everything included. After that, buy interviews when you need them, or subscribe while you're actively interviewing.`}
      />

      <div className="grid gap-5 md:grid-cols-3">
        {TIERS.map((t) => {
          const current = !guest && ((t.id === "trial" && days !== null && !pro) || (t.id === "pack" && credits > 0 && !pro) || (t.id === "pro" && pro));
          return (
            <Card key={t.id} className={`flex flex-col ${current ? "border-accent" : ""}`}>
              <div className="flex items-center justify-between">
                <div className="font-medium">{t.name}</div>
                {current && <Badge tone="accent">Current</Badge>}
              </div>
              <div className="mt-3 font-serif text-3xl">{t.price}</div>
              <div className="text-sm text-muted">{t.note}</div>
              <ul className="mt-5 flex-1 space-y-2 text-[15px] text-ink-soft">
                {t.features.map((f) => <li key={f}>{f}</li>)}
              </ul>
              <div className="mt-6">
                {t.id === "trial" &&
                  (guest ? (
                    <LinkButton href="/onboarding" className="w-full">Start your free week</LinkButton>
                  ) : (
                    <div className="text-center text-sm text-muted">
                      {pro ? "Included in Pro" : days !== null ? `${days} day${days === 1 ? "" : "s"} left` : "Your free week has ended"}
                    </div>
                  ))}
                {t.id === "pack" && (
                  <PlanButton guest={guest} action="pack" variant={pro ? "secondary" : "primary"}>
                    {credits > 0 ? `Add ${PRICES.pack.interviews} (you have ${credits})` : `Buy ${PRICES.pack.interviews} interviews`}
                  </PlanButton>
                )}
                {t.id === "pro" &&
                  (pro ? (
                    <PlanButton action="cancel" variant="secondary">Cancel Pro</PlanButton>
                  ) : (
                    <PlanButton guest={guest} action="pro">Subscribe</PlanButton>
                  ))}
              </div>
            </Card>
          );
        })}
      </div>

      <section className="grid gap-6 md:grid-cols-2">
        <Card>
          <SectionTitle>For recruiters and companies</SectionTitle>
          <p className="text-[15px] text-ink-soft">Create a verified twin of your interviewers so candidates can practise your process. You see aggregate insights only.</p>
          <Link href="/org/recruiter" className="mt-3 inline-block text-sm text-accent hover:underline">Create a verified twin</Link>
        </Card>
        <Card>
          <SectionTitle>For career services</SectionTitle>
          <p className="text-[15px] text-ink-soft">Seats for your students, practice assignments, and a cohort view of readiness.</p>
          <Link href="/org/campus" className="mt-3 inline-block text-sm text-accent hover:underline">See the campus dashboard</Link>
        </Card>
      </section>

      <section className="max-w-2xl">
        <SectionTitle>Questions</SectionTitle>
        <div className="space-y-4 text-[15px]">
          <p><span className="font-medium">What happens after the free week?</span> <span className="text-ink-soft">Your reports and progress stay. To keep practising, buy interviews or subscribe to Pro. Nothing is charged automatically.</span></p>
          <p><span className="font-medium">Can I cancel Pro?</span> <span className="text-ink-soft">Yes, any time. Interviews you bought don&apos;t expire.</span></p>
          <p><span className="font-medium">Are there ads?</span> <span className="text-ink-soft">Only on browsing pages, for profiles without a plan after the free week. Never before or during an interview, and never in your feedback.</span></p>
          <p><span className="font-medium">Can I get interviews without paying?</span> <span className="text-ink-soft">Share a real interview you had. Each published report adds one interview.</span></p>
        </div>
      </section>
    </div>
  );
}
