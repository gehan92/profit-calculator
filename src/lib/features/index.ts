import "server-only";
import { cache } from "react";
import type { AppLocale } from "@/i18n/config";
import { getDashboardContext } from "@/lib/auth/dashboard-access";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { FeatureRepository } from "./feature-repository";
import { resolveFeatures, type FeatureContext, type FeatureFlag } from "./flag";

/**
 * Which features are on for the logged-in person (spec D7, "How the code uses
 * it"): the database says which keys are on for them (status, plan, testers,
 * rollout), then the limits by role and language are applied. One answer per
 * request, shared by the menu and the page.
 *
 * Reads the login cookie: call it inside a <Suspense> boundary.
 */
const loadFlagState = cache(async (): Promise<{ keys: string[]; flags: FeatureFlag[] }> => {
  const repository = new FeatureRepository(await createSupabaseServerClient());
  const [keys, flags] = await Promise.all([repository.enabledKeys(), repository.list()]);
  return { keys, flags };
});

const loadFeatures = cache(async (role: FeatureContext["role"], locale: string): Promise<ReadonlySet<string>> => {
  const { keys, flags } = await loadFlagState();
  return resolveFeatures(keys, flags, { role, locale });
});

/**
 * Everything needed to decide one switch by hand (open, locked behind a plan, or off): the keys the database
 * says are on for this person, every switch, and who is asking. For features that follow the SHOP's plan.
 */
export async function getFeatureInput(
  locale: AppLocale,
): Promise<{ enabledKeys: string[]; flags: FeatureFlag[]; context: FeatureContext }> {
  const { membership } = await getDashboardContext(locale);
  const { keys, flags } = await loadFlagState();
  return { enabledKeys: keys, flags, context: { role: membership.role, locale } };
}

/** The features that are on for this person on a dashboard page in this language. */
export async function getFeatures(locale: AppLocale): Promise<ReadonlySet<string>> {
  const { membership } = await getDashboardContext(locale);
  return loadFeatures(membership.role, locale);
}

/** True when `key` is on for this person here. A page uses it like `if (!(await isFeatureOn("credit_book", locale))) notFound();`. */
export async function isFeatureOn(key: string, locale: AppLocale): Promise<boolean> {
  return (await getFeatures(locale)).has(key);
}
