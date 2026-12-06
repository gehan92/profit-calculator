import { createClient } from "@supabase/supabase-js";
import { supabaseConfig } from "./config";
import type { Database } from "./types";

/**
 * Supabase client for a visitor who is not logged in (and never reads or writes a
 * login cookie). It can only call what the database lets "anon" call, such as the
 * public bank check (`verify_report`). Create it where it is used.
 */
export function createSupabasePublicClient() {
  const { url, publishableKey } = supabaseConfig();
  return createClient<Database>(url, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
