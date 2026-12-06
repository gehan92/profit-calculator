import { createClient } from "@supabase/supabase-js";
import { cacheLife, cacheTag } from "next/cache";
import { supabaseConfig } from "@/lib/supabase/config";
import type { Database } from "@/lib/supabase/types";
import { FeatureRepository } from "./feature-repository";
import { onForEveryone, type FeatureFlag } from "./flag";

/** Saving a switch in Admin → Features expires this tag (`updateTag`), so a change shows at once. */
export const PUBLIC_FEATURES_CACHE_TAG = "public-features";

/**
 * Every feature switch, read the way a visitor reads it (key only, no login
 * cookie) and remembered by Next.js for a minute, so a page view costs no
 * database call. If the database cannot be reached the list is empty, which
 * hides every switchable tool (safe) and is remembered only for a few seconds.
 */
async function loadFlags(): Promise<FeatureFlag[]> {
  "use cache";
  cacheTag(PUBLIC_FEATURES_CACHE_TAG);
  cacheLife({ stale: 300, revalidate: 60, expire: 3600 });

  try {
    const { url, publishableKey } = supabaseConfig();
    const supabase = createClient<Database>(url, publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    return await new FeatureRepository(supabase).list();
  } catch {
    cacheLife({ stale: 300, revalidate: 5, expire: 30 });
    return [];
  }
}

/** The switches that are on for every visitor of a public page in this language (spec D1.1, D7). */
export async function getPublicFeatureKeys(locale: string): Promise<ReadonlySet<string>> {
  const flags = await loadFlags();
  return new Set(flags.filter((flag) => onForEveryone(flag, locale)).map((flag) => flag.key));
}

/** True when `key` is on for every visitor. A switched-off tool page uses it to answer 404. */
export async function isPublicFeatureOn(key: string, locale: string): Promise<boolean> {
  return (await getPublicFeatureKeys(locale)).has(key);
}
