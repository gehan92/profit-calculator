import "server-only";
import type { AppLocale } from "@/i18n/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { utcIsoDate } from "@/lib/dates";
import { StockReportRepository } from "@/lib/reports/stock-report-repository";
import { EXPIRY_SOON_DAYS, SLOW_MOVING_DAYS } from "./stock";
import { getStockAccess } from "./stock-access";
import { hasStockAlerts, isSlowCheckDay, stockAlerts, type StockAlerts } from "./stock-alerts";
import { StockRepository } from "./stock-repository";

/**
 * What Home should tell an owner about stock (low products, expiring batches, slow-moving products
 * once a week, what is owed to suppliers), or `null` when stock is not open for this shop or all is well. It must never
 * break Home: any failure just means no card.
 */
export async function loadStockAlerts(locale: AppLocale, businessId: string): Promise<StockAlerts | null> {
  try {
    const access = await getStockAccess(locale);
    if (access.state !== "on") return null;
    const db = await createSupabaseServerClient();
    const repository = new StockRepository(db);
    const today = utcIsoDate();
    const [levels, expiring, balances, slow] = await Promise.all([
      repository.levels(businessId),
      repository.expiring(businessId, EXPIRY_SOON_DAYS),
      repository.balances(businessId),
      // The slow-moving check is made once a week, so the other days skip the query.
      isSlowCheckDay(today) ? new StockReportRepository(db).slow(businessId, SLOW_MOVING_DAYS) : [],
    ]);
    const alerts = stockAlerts(levels, expiring, balances, today, slow);
    return hasStockAlerts(alerts) ? alerts : null;
  } catch {
    return null;
  }
}
