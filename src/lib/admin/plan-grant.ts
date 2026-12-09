import { z } from "zod";

/**
 * Giving a user Pro by hand ("free Pro" for a tester, a partner or a thank-you).
 * It is an ordinary `subscriptions` row with the gateway `manual`, so the same
 * `user_tier()` / `is_pro()` checks that protect paid Pro protect it, and it ends
 * by itself on its date. These are the pure rules; the writing is in
 * `AdminUserService`.
 */

/** The plan a given Pro uses (any "pro" plan: its tier is what counts). */
export const GRANT_PLAN_CODE = "pro_monthly";

/** The quick choices on the screen. */
export const GRANT_MONTH_CHOICES = [1, 3, 6, 12] as const;

/** The most months one grant may add, so a typing slip cannot give Pro for decades. */
export const GRANT_MAX_MONTHS = 24;

export const grantProSchema = z.object({
  months: z.number().int().min(1).max(GRANT_MAX_MONTHS),
  /** Why it was given: saved in the audit log, so the Admin can explain it later. */
  reason: z.string().trim().min(3).max(200),
});

export type GrantProInput = z.infer<typeof grantProSchema>;

/**
 * `date` plus whole calendar months, in UTC. A day that does not exist in the
 * new month moves to its last day (31 Jan + 1 month = 28 Feb), never into the next month.
 */
export function addMonths(date: Date, months: number): Date {
  const result = new Date(date.getTime());
  const day = result.getUTCDate();
  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)).getUTCDate();
  result.setUTCDate(Math.min(day, lastDay));
  return result;
}

/**
 * When a given Pro ends. A grant on top of one that is still running adds to the
 * time left (it never shortens it); otherwise the months count from now.
 */
export function grantEndsAt(now: Date, currentEnd: Date | null, months: number): Date {
  const base = currentEnd !== null && currentEnd.getTime() > now.getTime() ? currentEnd : now;
  return addMonths(base, months);
}
