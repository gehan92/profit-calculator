"use server";

import { revalidatePath, updateTag } from "next/cache";
import { authorizeAdmin } from "@/lib/admin/admin-guard";
import { featureAuditDetails } from "@/lib/admin/feature-audit";
import { AuditLog } from "@/lib/admin/audit-log";
import { FeatureQueryError, FeatureRepository } from "@/lib/features/feature-repository";
import { featurePatchSchema, type FeatureFlag } from "@/lib/features/flag";
import { PUBLIC_FEATURES_CACHE_TAG } from "@/lib/features/public-features";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export type UpdateFeatureResult =
  | { ok: true; flag: FeatureFlag; auditSaved: boolean }
  | { ok: false; error: "invalid" | "notAllowed" | "coreAlwaysOn" | "freePromise" | "failed" };

const KEY_PATTERN = /^[a-z][a-z0-9_]{1,40}$/;

/**
 * Admin → Features: changes one switch (spec D7): Off, Beta or On, the plan, the
 * rollout, the limits by role and language, the "What's new" note. Admin only,
 * checked against the rules for a switch, saved through the Admin's own login (the
 * database allows only admins, keeps a core feature on and a free-for-ever promise
 * free) and always logged with the old and new values.
 */
export async function updateFeature(key: string, patch: unknown): Promise<UpdateFeatureResult> {
  if (typeof key !== "string" || !KEY_PATTERN.test(key)) return { ok: false, error: "invalid" };
  const parsed = featurePatchSchema.safeParse(patch);
  if (!parsed.success) return { ok: false, error: "invalid" };

  const access = await authorizeAdmin("changeSettings");
  if (!access.ok) return access;

  try {
    const repository = new FeatureRepository(access.supabase);
    const before = (await repository.list()).find((flag) => flag.key === key);
    if (!before) return { ok: false, error: "invalid" };

    const flag = await repository.update(key, parsed.data, access.user.id);

    const auditSaved = await new AuditLog(createSupabaseAdminClient()).write({
      actorId: access.user.id,
      actorEmail: access.user.email,
      action: "feature.update",
      details: featureAuditDetails(before, flag, parsed.data),
    });
    revalidatePath("/admin/features");
    // Public pages (the calculators) read the switches from a short-lived cache: expire it so a change shows at once.
    updateTag(PUBLIC_FEATURES_CACHE_TAG);
    return { ok: true, flag, auditSaved };
  } catch (error) {
    if (error instanceof FeatureQueryError && error.rule !== "other") return { ok: false, error: error.rule };
    return { ok: false, error: "failed" };
  }
}
