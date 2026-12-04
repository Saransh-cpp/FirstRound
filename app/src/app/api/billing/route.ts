import { requireProfile } from "@/lib/guard";
import { creditBalance, updateDB } from "@/lib/db";
import { PRICES } from "@/lib/entitlements";

/**
 * Buy interviews, subscribe to Pro, or cancel Pro.
 * Production: Stripe Checkout (payment mode for interviews, subscription mode for Pro).
 */
export async function POST(req: Request) {
  const denied = requireProfile();
  if (denied) return denied;
  const { action } = (await req.json()) as { action: "pack" | "pro" | "cancel" };
  if (!["pack", "pro", "cancel"].includes(action)) return Response.json({ error: "Unknown plan." }, { status: 400 });
  const profile = updateDB((db) => {
    const now = new Date().toISOString();
    if (action === "pack") {
      if (db.profile.plan === "free") db.profile.plan = "pack";
      db.ledger.push({ at: now, delta: PRICES.pack.interviews, reason: `${PRICES.pack.interviews} interviews` });
    } else if (action === "pro") {
      db.profile.plan = "pro";
    } else {
      db.profile.plan = creditBalance(db) > 0 ? "pack" : "free";
    }
    return db.profile;
  });
  return Response.json({ profile });
}
