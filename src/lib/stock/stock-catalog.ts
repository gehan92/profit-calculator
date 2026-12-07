import "server-only";
import type { AppLocale } from "@/i18n/config";
import { getDashboardContext } from "@/lib/auth/dashboard-access";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { SaleBatch } from "./sale-quote";
import type { StockLevel } from "./stock";
import { getStockAccess } from "./stock-access";
import { StockRepository } from "./stock-repository";

/** What the entry screens need to know about stock. */
export interface StockCatalog {
  /** The shop uses stock and it is open (switch On, shop on Pro, shop setting on). */
  on: boolean;
  /** Packs can be opened into loose units. */
  openPacks: boolean;
  /** What is on the shelf per product (quantities and prices, never costs). */
  levels: readonly StockLevel[];
  /** The shop's plan lets stock be saved (the database asks for Pro). */
  canSave: boolean;
  /** The loads a sale takes from, with their prices: the Owner only, else `null`. */
  batches: readonly SaleBatch[] | null;
}

export const NO_STOCK: StockCatalog = { on: false, openPacks: false, levels: [], canSave: false, batches: null };

/**
 * Stock for Add entry, Products and the lists. It must never break those screens:
 * if anything goes wrong the shop simply behaves as a shop without stock.
 */
export async function loadStockCatalog(locale: AppLocale, businessId: string, withLevels: boolean): Promise<StockCatalog> {
  try {
    const access = await getStockAccess(locale);
    if (access.state !== "on") return NO_STOCK;
    const repository = new StockRepository(await createSupabaseServerClient());
    const { membership } = await getDashboardContext(locale);
    const [levels, batches] = withLevels
      ? await Promise.all([repository.levels(businessId), membership.role === "owner" ? repository.saleBatches(businessId) : null])
      : [[], null];
    return { on: true, openPacks: access.settings.open_packs, levels, canSave: !access.needsPro, batches };
  } catch {
    return NO_STOCK;
  }
}
