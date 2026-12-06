import "server-only";
import { notFound } from "next/navigation";
import type { AppLocale } from "@/i18n/config";
import { requireDashboardPage, type DashboardContext } from "@/lib/auth/dashboard-access";
import type { DashboardRoute } from "@/lib/roles";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getStockAccess } from "./stock-access";
import { StockRepository } from "./stock-repository";
import type { StockAccess } from "./stock-switches";

export interface StockPageAccess extends DashboardContext {
  access: StockAccess;
  repository: StockRepository;
}

/**
 * Opens a stock screen (spec D11): the role must be allowed there, and stock must
 * not be off for this shop (an off switch or a shop that does not count stock is
 * a plain "page not found", so nothing shows). A shop that is not on Pro still
 * gets in, with `access.state === "locked"`: the page shows the upgrade card and loads nothing.
 */
export async function requireStockPage(locale: AppLocale, route: DashboardRoute): Promise<StockPageAccess> {
  const context = await requireDashboardPage(locale, route);
  const access = await getStockAccess(locale);
  if (access.state === "off") notFound();
  return { ...context, access, repository: new StockRepository(await createSupabaseServerClient()) };
}
