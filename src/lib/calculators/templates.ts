import { createClient } from "@supabase/supabase-js";
import { cacheLife, cacheTag } from "next/cache";
import { DEFAULT_TEMPLATES, parseTemplates, type CalculatorTemplate } from "@/config/calculator-templates";
import { supabaseConfig } from "@/lib/supabase/config";
import type { Database } from "@/lib/supabase/types";

/** Saving a template in the admin panel expires this tag (`updateTag`), so the change shows at once. */
export const TEMPLATES_CACHE_TAG = "calculator-templates";

/**
 * The "What do you sell?" templates for the profit calculator (D1.1). They are the
 * same for every visitor, so they are read with a plain key-only connection (no
 * login cookie) and remembered by Next.js for a minute. If the database cannot be
 * reached, the built-in list is used and remembered only for a few seconds.
 */
export async function getCalculatorTemplates(): Promise<CalculatorTemplate[]> {
  "use cache";
  cacheTag(TEMPLATES_CACHE_TAG);
  cacheLife({ stale: 300, revalidate: 60, expire: 3600 });

  try {
    const { url, publishableKey } = supabaseConfig();
    const supabase = createClient<Database>(url, publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await supabase
      .from("calculator_templates")
      .select("key, cost_rows, calculator, active, sort");
    if (error) throw error;
    return parseTemplates(data);
  } catch {
    cacheLife({ stale: 300, revalidate: 5, expire: 30 });
    return [...DEFAULT_TEMPLATES];
  }
}
