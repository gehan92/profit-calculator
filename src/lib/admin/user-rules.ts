import type { PlatformRole } from "@/lib/roles";

/**
 * Who an Admin may block or delete (Part D4 "User actions"). Two safety rules
 * the document implies but a mistake could break:
 * - never yourself (an Admin must not lock themselves out of the panel);
 * - never another Admin (Admin roles change only on the Team screen).
 */
export type UserActionRefusal = "self" | "admin";

export function refuseUserAction(
  actorId: string,
  target: { id: string; platformRole: PlatformRole },
): UserActionRefusal | null {
  if (target.id === actorId) return "self";
  if (target.platformRole === "admin") return "admin";
  return null;
}

/**
 * "Type the email" / "type CONFIRM" boxes (Part C1.6): true when the typed
 * text is the expected text, ignoring spaces around it and capital letters
 * (an email is the same in any case).
 */
export function matchesTyped(typed: string, expected: string): boolean {
  const wanted = expected.trim().toLowerCase();
  return wanted !== "" && typed.trim().toLowerCase() === wanted;
}

/** The word typed to confirm dangerous settings changes such as maintenance mode. */
export const CONFIRM_WORD = "CONFIRM";

/** Why a platform role may not be changed (Team screen). */
export type RoleChangeRefusal = "self" | "blocked" | "same" | "lastAdmin";

/**
 * Making someone Support or Admin, or taking it away. Rules:
 * - never your own role (nobody removes or changes their own access by mistake);
 * - a blocked account cannot be given a team role;
 * - the role must really change;
 * - the last active Admin can never be demoted (`otherActiveAdmins` = active
 *   Admins besides the target), so the panel can never be left without one.
 */
export function refuseRoleChange(
  actorId: string,
  target: { id: string; platformRole: PlatformRole; blocked: boolean },
  newRole: PlatformRole,
  otherActiveAdmins: number,
): RoleChangeRefusal | null {
  if (target.id === actorId) return "self";
  if (target.platformRole === newRole) return "same";
  if (target.blocked && newRole !== "user") return "blocked";
  if (target.platformRole === "admin" && newRole !== "admin" && otherActiveAdmins < 1) return "lastAdmin";
  return null;
}

/** Admin is powerful, so giving it or taking it away also asks for the person's email to be typed. */
export function roleChangeNeedsEmail(from: PlatformRole, to: PlatformRole): boolean {
  return from === "admin" || to === "admin";
}
