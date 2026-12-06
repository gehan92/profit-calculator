import "server-only";
import { cache } from "react";
import type { AppLocale } from "@/i18n/config";
import { getDashboardContext } from "@/lib/auth/dashboard-access";
import { getFeatureInput } from "@/lib/features";
import { ReportRepository } from "@/lib/reports/report-repository";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { parseStockChoices } from "./stock-settings";
import { resolveStockAccess, type StockAccess } from "./stock-switches";

/** The shop's plan: one answer per request, shared by the menu and the page. */
const shopTierOnce = cache(async (businessId: string) =>
  new ReportRepository(await createSupabaseServerClient()).shopTier(businessId),
);

/**
 * What the logged-in person may do with stock in their shop (spec D11): the
 * admin's switches, the plan of the SHOP, the shop's own Stock settings and the
 * person's role. One answer per request. Reads the login cookie: call it inside <Suspense>.
 */
export const getStockAccess = cache(async (locale: AppLocale): Promise<StockAccess> => {
  const { membership } = await getDashboardContext(locale);
  const [features, shopTier] = await Promise.all([getFeatureInput(locale), shopTierOnce(membership.business.id)]);
  return resolveStockAccess(
    {
      ...features,
      shopTier,
      businessType: membership.business.business_type,
      choices: parseStockChoices(membership.business.stock_settings),
    },
    membership.role,
  );
});
