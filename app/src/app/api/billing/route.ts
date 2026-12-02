import { requireProfile } from "@/lib/guard";
import { updateDB } from "@/lib/db";

/**
 * Prototype billing in test mode: no payment is taken.
 * Production: Stripe Checkout (payment mode for packs, subscription mode for Pro/Pro+).
 */
export async function POST(req: Request) {
  const denied = requireProfile();
  if (denied) return denied;
  const { action } = (await req.json()) as { action: "trial" | "pack" | "pro" | "proplus" | "free" };
  const profile = updateDB((db) => {
    const now = new Date();
    if (action === "trial") {
      db.profile.plan = "pro";
      db.profile.trialEndsAt = new Date(now.getTime() + 7 * 86400000).toISOString();
    } else if (action === "pack") {
      if (db.profile.plan === "free") db.profile.plan = "pack";
      db.ledger.push({ at: now.toISOString(), delta: 10, reason: "Interview pack (10)" });
    } else if (action === "pro" || action === "proplus") {
      db.profile.plan = action;
      db.profile.trialEndsAt = undefined;
    } else if (action === "free") {
      db.profile.plan = "free";
      db.profile.trialEndsAt = undefined;
    }
    return db.profile;
  });
  return Response.json({ profile });
}
