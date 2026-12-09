import type { SupabaseClient } from "@supabase/supabase-js";
import type { PlatformRole } from "@/lib/roles";
import { removeAvatarFiles } from "@/lib/account/avatar-storage";
import type { Database, Json } from "@/lib/supabase/types";
import { randomUUID } from "node:crypto";
import { AuditLog, type AuditAction } from "./audit-log";
import { maskEmail } from "./mask";
import { GRANT_PLAN_CODE, grantEndsAt, type GrantProInput } from "./plan-grant";
import { matchesTyped, refuseRoleChange, refuseUserAction, roleChangeNeedsEmail } from "./user-rules";

export type UserActionError =
  | "notFound"
  | "self"
  | "admin"
  | "emailMismatch"
  | "noEmail"
  | "alreadyPro"
  | "notGiven"
  | "same"
  | "blocked"
  | "lastAdmin"
  | "failed";

/** `auditSaved: false` means the action worked but its log row could not be saved. */
export type UserActionResult = { ok: true; auditSaved: boolean } | { ok: false; error: UserActionError };

/** Giving Pro also says when it ends, and whether it added to a grant that was still running. */
export type GrantProResult =
  | { ok: true; auditSaved: boolean; endsAt: string; extended: boolean }
  | { ok: false; error: UserActionError };

/** Sends a login link to an email address (Support's "login help"). */
export type SendLoginLink = (email: string) => Promise<boolean>;

interface Target {
  id: string;
  email: string | null;
  fullName: string | null;
  platformRole: PlatformRole;
  blocked: boolean;
}

/** A subscription that is still running, as far as this service needs to know. */
interface RunningPlan {
  id: string;
  gateway: string;
  status: string;
  current_period_end: string | null;
}

/**
 * What an Admin does to another user (Part D4 "User actions"): block, unblock,
 * delete (typing their email), send login help, give or take back a free Pro,
 * change a team role and sign a user out of every device. Every action writes an
 * `audit_log` row (Part B3).
 *
 * It works with the SECRET-key client, which skips Row Level Security, so
 * the caller must already have checked the role (`authorizeAdmin`). Two
 * safety rules are enforced here as well: never yourself, never another Admin
 * (see `refuseUserAction`).
 */
export class AdminUserService {
  private readonly audit: AuditLog;

  constructor(
    private readonly admin: SupabaseClient<Database>,
    private readonly actor: { id: string; email: string | null },
  ) {
    this.audit = new AuditLog(admin);
  }

  /** Pauses an account ("Your account is paused" screen, Part C2) or lets it back in. */
  async setBlocked(targetId: string, blocked: boolean): Promise<UserActionResult> {
    const target = await this.load(targetId);
    if (!target) return { ok: false, error: "notFound" };
    const refusal = refuseUserAction(this.actor.id, target);
    if (refusal) return { ok: false, error: refusal };

    const { data, error } = await this.admin
      .from("profiles")
      .update({ status: blocked ? "blocked" : "active" })
      .eq("id", targetId)
      .select("id");
    if (error || data.length === 0) return { ok: false, error: "failed" };

    return this.logged(blocked ? "user.block" : "user.unblock", target);
  }

  /**
   * Deletes the login and, through the database's cascade rules, the profile,
   * shops, members and entries (Part F3 schema notes, migration 0002), plus the
   * profile photo files in Storage (they are not tied to the login). The
   * Admin must type the user's email exactly (Part C1.6).
   */
  async deleteUser(targetId: string, typedEmail: string): Promise<UserActionResult> {
    const target = await this.load(targetId);
    if (!target) return { ok: false, error: "notFound" };
    const refusal = refuseUserAction(this.actor.id, target);
    if (refusal) return { ok: false, error: refusal };
    if (!target.email || !matchesTyped(typedEmail, target.email)) return { ok: false, error: "emailMismatch" };

    // Profile photos are not tied to the login, so they would stay behind: remove them first.
    // If that fails nothing is deleted yet and the Admin can simply try again.
    try {
      await removeAvatarFiles(this.admin, targetId);
    } catch {
      return { ok: false, error: "failed" };
    }

    const { error } = await this.admin.auth.admin.deleteUser(targetId);
    if (error) return { ok: false, error: "failed" };

    return this.logged("user.delete", target);
  }

  /** Sends the user a fresh login link by email. Open to Support as well as Admin. */
  async sendLoginHelp(targetId: string, send: SendLoginLink): Promise<UserActionResult> {
    const target = await this.load(targetId);
    if (!target) return { ok: false, error: "notFound" };
    if (!target.email) return { ok: false, error: "noEmail" };
    if (!(await send(target.email))) return { ok: false, error: "failed" };

    return this.logged("user.login_help", target);
  }


  /**
   * Gives Pro for some months ("free Pro", spec D4). It is a `manual` subscription, so
   * the normal Pro checks apply and it ends by itself. A grant on top of one still
   * running adds to it. A user who already pays (or has a Pro with no end date) is
   * refused: a gift would only hide when their payment stops.
   */
  async grantPro(targetId: string, input: GrantProInput, now = new Date()): Promise<GrantProResult> {
    const target = await this.load(targetId);
    if (!target) return { ok: false, error: "notFound" };

    const running = await this.runningPlans(targetId, now);
    if (running === null) return { ok: false, error: "failed" };
    const given = running.filter((plan) => plan.gateway === "manual" && plan.status === "active");
    if (running.some((plan) => !given.includes(plan) || plan.current_period_end === null)) {
      return { ok: false, error: "alreadyPro" };
    }

    const latest = given.reduce<RunningPlan | null>(
      (best, plan) => (best === null || new Date(plan.current_period_end!) > new Date(best.current_period_end!) ? plan : best),
      null,
    );
    const endsAt = grantEndsAt(now, latest ? new Date(latest.current_period_end!) : null, input.months);

    const saved = latest
      ? await this.admin
          .from("subscriptions")
          .update({ current_period_end: endsAt.toISOString(), updated_at: now.toISOString() })
          .eq("id", latest.id)
          .select("id")
      : await this.admin
          .from("subscriptions")
          .insert({
            user_id: targetId,
            plan_code: GRANT_PLAN_CODE,
            gateway: "manual",
            gateway_subscription_id: `grant_${randomUUID()}`,
            status: "active",
            currency: "LKR",
            amount_cents: 0,
            current_period_end: endsAt.toISOString(),
          })
          .select("id");
    if (saved.error || saved.data.length === 0) return { ok: false, error: "failed" };

    const auditSaved = await this.write("user.grant_pro", target, {
      months: input.months,
      until: endsAt.toISOString(),
      reason: input.reason,
      extended: latest !== null,
    });
    return { ok: true, auditSaved, endsAt: endsAt.toISOString(), extended: latest !== null };
  }

  /** Ends a Pro that was given by hand, now. A paid Pro is never touched here (that is a refund). */
  async removeGivenPro(targetId: string, reason: string, now = new Date()): Promise<UserActionResult> {
    const target = await this.load(targetId);
    if (!target) return { ok: false, error: "notFound" };

    const { data, error } = await this.admin
      .from("subscriptions")
      .update({ status: "cancelled", current_period_end: now.toISOString(), updated_at: now.toISOString() })
      .eq("user_id", targetId)
      .eq("gateway", "manual")
      .eq("status", "active")
      .select("id");
    if (error) return { ok: false, error: "failed" };
    if (data.length === 0) return { ok: false, error: "notGiven" };

    return this.logged("user.remove_pro", target, { reason });
  }

  /**
   * Makes someone Support or Admin, or an ordinary user again (Team screen). Never your
   * own role, never the last Admin, and giving or taking Admin asks for the person's
   * email to be typed. A new team member sets up two-step login on their first visit.
   */
  async setPlatformRole(targetId: string, role: PlatformRole, typedEmail: string | null): Promise<UserActionResult> {
    const target = await this.load(targetId);
    if (!target) return { ok: false, error: "notFound" };

    const { count, error: countError } = await this.admin
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .eq("platform_role", "admin")
      .eq("status", "active")
      .neq("id", targetId);
    if (countError) return { ok: false, error: "failed" };

    const refusal = refuseRoleChange(this.actor.id, target, role, count ?? 0);
    if (refusal) return { ok: false, error: refusal };
    if (roleChangeNeedsEmail(target.platformRole, role) && (!target.email || !matchesTyped(typedEmail ?? "", target.email))) {
      return { ok: false, error: "emailMismatch" };
    }

    const { data, error } = await this.admin.from("profiles").update({ platform_role: role }).eq("id", targetId).select("id");
    if (error || data.length === 0) return { ok: false, error: "failed" };

    return this.logged("user.role_change", target, { from: target.platformRole, to: role });
  }

  /**
   * Removes every login of a user, so every phone and laptop must log in again. A page
   * already open keeps working until its access pass runs out (up to an hour).
   */
  async signOutEverywhere(targetId: string): Promise<UserActionResult> {
    const target = await this.load(targetId);
    if (!target) return { ok: false, error: "notFound" };
    if (target.id === this.actor.id) return { ok: false, error: "self" };

    const { data, error } = await this.admin.rpc("admin_sign_out_user", { target: targetId });
    if (error) return { ok: false, error: "failed" };

    return this.logged("user.sign_out_all", target, { sessions: data });
  }

  /** The subscriptions that count right now (`null` when they could not be read). */
  private async runningPlans(userId: string, now: Date): Promise<RunningPlan[] | null> {
    const { data, error } = await this.admin
      .from("subscriptions")
      .select("id, gateway, status, current_period_end")
      .eq("user_id", userId)
      .in("status", ["trialing", "active", "past_due"]);
    if (error) return null;
    return data.filter((plan) => plan.current_period_end === null || new Date(plan.current_period_end) > now);
  }

  private async load(id: string): Promise<Target | null> {
    const { data: profile } = await this.admin
      .from("profiles")
      .select("id, full_name, platform_role, status")
      .eq("id", id)
      .maybeSingle();
    if (!profile) return null;

    const { data: account } = await this.admin.auth.admin.getUserById(id);
    return {
      id: profile.id,
      email: account.user?.email ?? null,
      fullName: profile.full_name,
      platformRole: profile.platform_role,
      blocked: profile.status === "blocked",
    };
  }

  private async logged(action: AuditAction, target: Target, details: Record<string, Json> = {}): Promise<UserActionResult> {
    return { ok: true, auditSaved: await this.write(action, target, details) };
  }

  private write(action: AuditAction, target: Target, details: Record<string, Json> = {}): Promise<boolean> {
    return this.audit.write({
      actorId: this.actor.id,
      actorEmail: this.actor.email,
      action,
      targetUserId: target.id,
      // Masked, like everywhere an admin sees a user (Part B4); the id says who it was.
      details: { email: maskEmail(target.email), ...details },
    });
  }
}
