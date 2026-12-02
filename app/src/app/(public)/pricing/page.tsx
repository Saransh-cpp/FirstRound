import Link from "next/link";
import { Badge, Card, Notice, PageHeader, SectionTitle } from "@/components/ui";
import { PlanButton } from "@/components/plan-button";
import { creditBalance, readDB } from "@/lib/db";
import { subscriptionActive, trialDaysLeft } from "@/lib/entitlements";

const TIERS = [
  {
    id: "free",
    name: "Free",
    price: "CHF 0",
    note: "with ads",
    features: ["2 short interviews a week", "Behavioural and your main field", "Summary feedback", "Earn interviews by sharing real ones"],
  },
  {
    id: "pack",
    name: "Interview pack",
    price: "CHF 15",
    note: "10 interviews, no expiry",
    features: ["Any length and field", "Full feedback and drills", "Interviewer twins", "No ads"],
  },
  {
    id: "pro",
    name: "Pro",
    price: "CHF 12",
    note: "per month · first week free",
    features: ["Unlimited practice (fair use)", "Full interview loops", "Progress over time", "Coding and case workspaces"],
  },
  {
    id: "proplus",
    name: "Pro+",
    price: "CHF 25",
    note: "per month",
    features: ["Everything in Pro", "Video interviewer", "Panel interviews", "Hiring committee debrief"],
  },
];

export default function Pricing() {
  const db = readDB();
  const plan = db.profile.plan;
  const trial = trialDaysLeft(db);
  const credits = creditBalance(db);
  const active = subscriptionActive(db);
  const guest = !db.profile.onboarded;

  return (
    <div className="space-y-12">
      <PageHeader title="Plans" description="Practise for free, buy a pack for one application round, or subscribe while you're actively interviewing." />
      <Notice>Test mode: no payment is taken in this prototype.</Notice>

      <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
        {TIERS.map((t) => {
          const current =
            !guest &&
            ((t.id === "free" && plan === "free") || (t.id === "pack" && plan === "pack") || (t.id === plan && active));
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
                {t.id === "free" && plan !== "free" && <PlanButton guest={guest} action="free" variant="secondary">Switch to free</PlanButton>}
                {t.id === "pack" && <PlanButton guest={guest} action="pack" variant={plan === "pack" ? "secondary" : "primary"}>{credits > 0 ? `Add 10 (you have ${credits})` : "Buy pack"}</PlanButton>}
                {t.id === "pro" &&
                  (plan === "pro" && active ? (
                    trial !== null ? <PlanButton guest={guest} action="pro">Subscribe · {trial} trial days left</PlanButton> : <div className="text-center text-sm text-muted">Active</div>
                  ) : (
                    <PlanButton guest={guest} action={db.profile.trialEndsAt ? "pro" : "trial"}>{db.profile.trialEndsAt ? "Subscribe" : "Start free week"}</PlanButton>
                  ))}
                {t.id === "proplus" && (plan === "proplus" && active ? <div className="text-center text-sm text-muted">Active</div> : <PlanButton guest={guest} action="proplus" variant="secondary">Choose Pro+</PlanButton>)}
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
          <p><span className="font-medium">Where do the ads appear?</span> <span className="text-ink-soft">Only on browsing pages for free accounts. Never before or during an interview, and never in your feedback.</span></p>
          <p><span className="font-medium">Can I cancel?</span> <span className="text-ink-soft">Yes, any time. Packs don&apos;t expire.</span></p>
          <p><span className="font-medium">How do I get free interviews?</span> <span className="text-ink-soft">Share a real interview you had. Each published report adds one interview.</span></p>
        </div>
      </section>
    </div>
  );
}
