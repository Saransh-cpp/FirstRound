import type { DB, Interview } from "./types";
import { creditBalance, TRIAL_DAYS } from "./db";

/**
 * Plans: a free week with everything included, then either bought interviews
 * or Pro (monthly). Prices are in CHF.
 */
export const PRICES = {
  pack: { chf: 15, interviews: 10 },
  pro: { chf: 10 },
} as const;
export { TRIAL_DAYS };

/** The free week that starts with the profile. */
export function trialActive(db: DB) {
  const t = db.profile.trialEndsAt;
  return !!t && new Date(t).getTime() > Date.now();
}

export function trialDaysLeft(db: DB) {
  if (!trialActive(db)) return null;
  return Math.max(1, Math.ceil((new Date(db.profile.trialEndsAt!).getTime() - Date.now()) / 86400000));
}

export function subscriptionActive(db: DB) {
  return db.profile.plan === "pro";
}

/** The free week or Pro: every length, the whole process, drills. */
export function fullAccess(db: DB) {
  return subscriptionActive(db) || trialActive(db);
}

/** Whether the candidate can start an interview now. */
export function canPractise(db: DB) {
  return fullAccess(db) || creditBalance(db) > 0;
}

/** Profiles whose free week is over and who haven't chosen a plan yet. */
export function needsPlan(db: DB) {
  return db.profile.onboarded && !canPractise(db);
}

/** Decide how an interview is paid for when the candidate starts it. */
export function entitlementFor(db: DB, iv: Interview): Interview["creditUsed"] | null {
  if (iv.creditUsed) return iv.creditUsed;
  if (subscriptionActive(db)) return "subscription";
  if (trialActive(db)) return "trial";
  if (creditBalance(db) <= 0) return null;
  // A short drill after an interview doesn't use up a bought interview.
  return iv.drillCompetency ? "free" : "pack";
}

export function canUseLoops(db: DB) {
  return fullAccess(db);
}

/** Sponsor slots on browsing pages, only for profiles without a plan after the free week. */
export function showAds(db: DB) {
  return needsPlan(db);
}

/** Short status for the header and Home. */
export function planStatus(db: DB) {
  const credits = creditBalance(db);
  const days = trialDaysLeft(db);
  const left = `${credits} interview${credits === 1 ? "" : "s"} left`;
  if (subscriptionActive(db)) return "Pro";
  if (days !== null) return `Free week · ${days} day${days === 1 ? "" : "s"} left`;
  if (credits > 0) return left;
  return "Choose a plan";
}
