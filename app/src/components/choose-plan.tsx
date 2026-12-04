import Link from "next/link";
import { Card } from "./ui";
import { PlanButton } from "./plan-button";
import { PRICES } from "@/lib/entitlements";

/** Shown once the free week is over: buy interviews or subscribe. */
export function ChoosePlan({ title = "Your free week has ended", className }: { title?: string; className?: string }) {
  return (
    <Card className={className}>
      <h2 className="font-serif text-[24px]">{title}</h2>
      <p className="mt-1 max-w-xl text-[15px] text-ink-soft">
        Your reports and progress stay. To keep practising, buy interviews when you need them, or subscribe while you&apos;re actively interviewing.
      </p>
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col rounded-2xl border border-line p-5">
          <div className="font-medium">{PRICES.pack.interviews} interviews</div>
          <div className="mt-1 font-serif text-2xl">CHF {PRICES.pack.chf}</div>
          <div className="mt-1 flex-1 text-sm text-muted">Any round, length and field. They don&apos;t expire.</div>
          <div className="mt-4">
            <PlanButton action="pack" variant="secondary">Buy {PRICES.pack.interviews} interviews</PlanButton>
          </div>
        </div>
        <div className="flex flex-col rounded-2xl border border-line p-5">
          <div className="font-medium">Pro</div>
          <div className="mt-1 font-serif text-2xl">
            CHF {PRICES.pro.chf}
            <span className="ml-1 font-sans text-sm text-muted">a month</span>
          </div>
          <div className="mt-1 flex-1 text-sm text-muted">Unlimited practice, the whole hiring process and progress over time. Cancel any time.</div>
          <div className="mt-4">
            <PlanButton action="pro">Subscribe</PlanButton>
          </div>
        </div>
      </div>
      <p className="mt-4 text-sm text-muted">
        You can also <Link href="/contribute" className="text-accent hover:underline">share a real interview you had</Link> to get one more.
      </p>
    </Card>
  );
}
