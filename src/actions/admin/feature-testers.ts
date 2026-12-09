"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { AdminRepository, type AdminFeatureTester, type AuditRow } from "@/lib/admin/admin-repository";
import { authorizeAdmin } from "@/lib/admin/admin-guard";
import { AuditLog } from "@/lib/admin/audit-log";
import { maskEmail } from "@/lib/admin/mask";
import { FeatureRepository } from "@/lib/features/feature-repository";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const KEY_PATTERN = /^[a-z][a-z0-9_]{1,40}$/;
const emailSchema = z.email().max(254);

/** How many past changes the "Change log" of one switch shows. */
const CHANGE_LOG_SIZE = 10;

export type FeatureDetails =
  | { ok: true; testers: AdminFeatureTester[]; changes: AuditRow[] }
  | { ok: false; error: "invalid" | "notAllowed" | "failed" };

export type TesterChangeResult =
  | { ok: true; testers: AdminFeatureTester[]; auditSaved: boolean }
  | { ok: false; error: "invalid" | "notAllowed" | "notFound" | "failed" };

/** Admin → Features → "More options": the testers of one switch and its last changes. */
export async function loadFeatureDetails(key: string): Promise<FeatureDetails> {
  if (typeof key !== "string" || !KEY_PATTERN.test(key)) return { ok: false, error: "invalid" };
  const access = await authorizeAdmin("changeSettings");
  if (!access.ok) return access;

  try {
    const repository = new AdminRepository(access.supabase);
    const [testers, log] = await Promise.all([
      repository.featureTesters(key),
      repository.listAudit({ actions: ["feature.update", "feature.tester"], featureKey: key, pageSize: CHANGE_LOG_SIZE }),
    ]);
    return { ok: true, testers, changes: log.rows };
  } catch {
    return { ok: false, error: "failed" };
  }
}

/**
 * Turns a feature On (or Off) for one person by their exact email, whatever the switch's
 * status says (unless it is Off for everyone: that kill switch beats everything).
 */
export async function setFeatureTester(key: string, email: string, enabled: boolean): Promise<TesterChangeResult> {
  const parsedEmail = emailSchema.safeParse(typeof email === "string" ? email.trim() : "");
  if (typeof key !== "string" || !KEY_PATTERN.test(key) || !parsedEmail.success || typeof enabled !== "boolean") {
    return { ok: false, error: "invalid" };
  }
  const access = await authorizeAdmin("changeSettings");
  if (!access.ok) return access;

  try {
    const admin = new AdminRepository(access.supabase);
    const { users } = await admin.listUsers({ search: parsedEmail.data, pageSize: 1 });
    const found = users[0];
    if (!found) return { ok: false, error: "notFound" };

    await new FeatureRepository(access.supabase).setTester(key, found.id, enabled);
    const auditSaved = await new AuditLog(createSupabaseAdminClient()).write({
      actorId: access.user.id,
      actorEmail: access.user.email,
      action: "feature.tester",
      targetUserId: found.id,
      details: { key, change: enabled ? "switched on for this person" : "switched off for this person", email: maskEmail(parsedEmail.data) },
    });
    revalidatePath("/admin/features");
    return { ok: true, testers: await admin.featureTesters(key), auditSaved };
  } catch {
    return { ok: false, error: "failed" };
  }
}

/** Takes one person off a feature's tester list (the switch's own rules apply to them again). */
export async function removeFeatureTester(key: string, userId: string): Promise<TesterChangeResult> {
  if (typeof key !== "string" || !KEY_PATTERN.test(key) || !z.uuid().safeParse(userId).success) return { ok: false, error: "invalid" };
  const access = await authorizeAdmin("changeSettings");
  if (!access.ok) return access;

  try {
    const admin = new AdminRepository(access.supabase);
    await new FeatureRepository(access.supabase).removeTester(key, userId);
    const auditSaved = await new AuditLog(createSupabaseAdminClient()).write({
      actorId: access.user.id,
      actorEmail: access.user.email,
      action: "feature.tester",
      targetUserId: userId,
      details: { key, change: "this person was removed from the testers" },
    });
    revalidatePath("/admin/features");
    return { ok: true, testers: await admin.featureTesters(key), auditSaved };
  } catch {
    return { ok: false, error: "failed" };
  }
}
