"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { AdminRepository } from "@/lib/admin/admin-repository";
import { AdminUserService, type GrantProResult, type UserActionError, type UserActionResult } from "@/lib/admin/admin-user-service";
import { authorizeAdmin } from "@/lib/admin/admin-guard";
import type { AdminPermission } from "@/lib/admin/admin-roles";
import { sendLoginLink } from "@/lib/admin/login-help";
import { grantProSchema } from "@/lib/admin/plan-grant";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

/**
 * User actions in the admin panel (Part F4.2 `actions/admin/users.ts`).
 * Each one: validate → check the role (`authorizeAdmin`) → act with the
 * secret-key client → write an audit_log row → refresh the panel.
 */

type Refused = { ok: false; error: UserActionError | "invalid" | "notAllowed" };
export type AdminUserActionResult = Extract<UserActionResult, { ok: true }> | Refused;
export type AdminGrantProResult = Extract<GrantProResult, { ok: true }> | Refused;

const userIdSchema = z.uuid();
const roleSchema = z.enum(["user", "support", "admin"]);
const reasonSchema = z.string().trim().min(3).max(200);
const emailSchema = z.email().max(254);

async function run<T extends { ok: boolean }>(
  permission: AdminPermission,
  userId: string,
  act: (service: AdminUserService) => Promise<T>,
): Promise<T | Refused> {
  if (!userIdSchema.safeParse(userId).success) return { ok: false, error: "invalid" };

  const access = await authorizeAdmin(permission);
  if (!access.ok) return access;

  try {
    const service = new AdminUserService(createSupabaseAdminClient(), {
      id: access.user.id,
      email: access.user.email,
    });
    const result = await act(service);
    if (result.ok) revalidatePath("/admin", "layout");
    return result;
  } catch {
    return { ok: false, error: "failed" };
  }
}

/** Pauses an account (Admin only). */
export async function blockUser(userId: string): Promise<AdminUserActionResult> {
  return run("manageUsers", userId, (service) => service.setBlocked(userId, true));
}

/** Lets a paused account back in (Admin only). */
export async function unblockUser(userId: string): Promise<AdminUserActionResult> {
  return run("manageUsers", userId, (service) => service.setBlocked(userId, false));
}

/** Deletes an account and everything in it (Admin only). `typedEmail` must be the user's email. */
export async function deleteUser(userId: string, typedEmail: string): Promise<AdminUserActionResult> {
  if (typeof typedEmail !== "string") return { ok: false, error: "invalid" };
  return run("manageUsers", userId, (service) => service.deleteUser(userId, typedEmail));
}

/** Emails the user a new login link (Support and Admin). */
export async function sendLoginHelp(userId: string): Promise<AdminUserActionResult> {
  return run("sendLoginHelp", userId, (service) => service.sendLoginHelp(userId, sendLoginLink));
}

/** Gives Pro for some months, with the reason saved in the audit log (Admin only). */
export async function giveFreePro(userId: string, input: unknown): Promise<AdminGrantProResult> {
  const parsed = grantProSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  return run("managePlans", userId, (service) => service.grantPro(userId, parsed.data));
}

/** Ends a Pro that was given by hand (Admin only). A paid Pro is never touched. */
export async function removeFreePro(userId: string, reason: string): Promise<AdminUserActionResult> {
  const parsed = reasonSchema.safeParse(reason);
  if (!parsed.success) return { ok: false, error: "invalid" };
  return run("managePlans", userId, (service) => service.removeGivenPro(userId, parsed.data));
}

/** Signs a user out of every device (Admin only). */
export async function signOutEverywhere(userId: string): Promise<AdminUserActionResult> {
  return run("manageUsers", userId, (service) => service.signOutEverywhere(userId));
}

/**
 * Makes someone Support or Admin, or an ordinary user again (Admin only). For Admin
 * (giving or taking it away) `typedEmail` must be the person's email.
 */
export async function changePlatformRole(userId: string, role: string, typedEmail: string | null): Promise<AdminUserActionResult> {
  const parsed = roleSchema.safeParse(role);
  if (!parsed.success || (typedEmail !== null && typeof typedEmail !== "string")) return { ok: false, error: "invalid" };
  return run("manageTeam", userId, (service) => service.setPlatformRole(userId, parsed.data, typedEmail));
}

/**
 * Team → "Add a team member": finds the person by their exact email (they must
 * already have an account), then gives the role. Admin only.
 */
export async function addTeamMember(email: string, role: string): Promise<AdminUserActionResult> {
  const parsedEmail = emailSchema.safeParse(typeof email === "string" ? email.trim() : "");
  const parsedRole = roleSchema.safeParse(role);
  if (!parsedEmail.success || !parsedRole.success || parsedRole.data === "user") return { ok: false, error: "invalid" };

  const access = await authorizeAdmin("manageTeam");
  if (!access.ok) return access;

  try {
    // The exact-match search the Users screen uses: nothing is guessed from part of an email.
    const { users } = await new AdminRepository(access.supabase).listUsers({ search: parsedEmail.data, pageSize: 1 });
    const found = users[0];
    if (!found) return { ok: false, error: "notFound" };
    return await run("manageTeam", found.id, (service) => service.setPlatformRole(found.id, parsedRole.data, parsedEmail.data));
  } catch {
    return { ok: false, error: "failed" };
  }
}
