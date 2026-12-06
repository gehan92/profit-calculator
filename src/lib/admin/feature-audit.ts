import type { FeatureFlag, FeaturePatch } from "@/lib/features/flag";
import type { Json } from "@/lib/supabase/types";

/** The fields of a switch the Admin can change (the keys of a `FeaturePatch`). */
const FIELD_NAMES = ["status", "minPlan", "roles", "locales", "countries", "rolloutPercent", "whatsNew"] as const satisfies readonly (keyof FeaturePatch)[];

/**
 * What goes in the audit log for a changed switch: only the fields the Admin
 * changed, as they were and as they are now. Never anything about a shop.
 */
export function featureAuditDetails(
  before: FeatureFlag,
  after: FeatureFlag,
  patch: FeaturePatch,
): { key: string; from: Record<string, Json>; to: Record<string, Json> } {
  const from: Record<string, Json> = {};
  const to: Record<string, Json> = {};
  for (const field of FIELD_NAMES) {
    if (patch[field] === undefined) continue;
    from[field] = before[field];
    to[field] = after[field];
  }
  return { key: after.key, from, to };
}
