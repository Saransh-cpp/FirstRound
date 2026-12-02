import type { DB, Interview, PlanTier } from "./types";
import { creditBalance } from "./db";

export const PLAN_LABEL: Record<PlanTier, string> = {
  free: "Free",
  pack: "Interview pack",
  pro: "Pro",
  proplus: "Pro+",
};

export function subscriptionActive(db: DB) {
  const p = db.profile;
  if (p.plan !== "pro" && p.plan !== "proplus") return false;
  if (p.trialEndsAt && new Date(p.trialEndsAt) < new Date()) return false;
  return true;
}

export function trialDaysLeft(db: DB) {
  const t = db.profile.trialEndsAt;
  if (!t) return null;
  return Math.max(0, Math.ceil((new Date(t).getTime() - Date.now()) / 86400000));
}

export function freeSessionsLeft(db: DB) {
  const weekAgo = Date.now() - 7 * 86400000;
  const used = Object.values(db.interviews).filter(
    (iv) => iv.creditUsed === "free" && iv.startedAt && new Date(iv.startedAt).getTime() > weekAgo,
  ).length;
  return Math.max(0, 2 - used);
}

/** Decide how an interview is paid for when the candidate joins. */
export function entitlementFor(db: DB, iv: Interview): Interview["creditUsed"] | null {
  if (iv.creditUsed) return iv.creditUsed;
  if (iv.drillCompetency) return "free"; // short drills are always included
  if (subscriptionActive(db)) return "subscription";
  if (creditBalance(db) > 0) return "pack";
  if (freeSessionsLeft(db) > 0 && iv.length === "short") return "free";
  return null;
}

export function canUseLoops(db: DB) {
  return subscriptionActive(db);
}

export function showAds(db: DB) {
  return db.profile.plan === "free" && creditBalance(db) <= 0;
}
