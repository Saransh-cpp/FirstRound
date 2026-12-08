import type { DB, Interview } from "./types";

/**
 * The MVP has no plans or prices: every interview is free.
 * The interview still records how it was paid for, so a later version can bring plans back.
 */
export function entitlementFor(_db: DB, iv: Interview): NonNullable<Interview["creditUsed"]> {
  return iv.creditUsed ?? "free";
}
