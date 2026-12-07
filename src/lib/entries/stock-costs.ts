import { monthOf, type IsoDate } from "@/lib/dates";

/**
 * What a shop that keeps stock must add to its money entries to get its real profit
 * (spec D11): the money paid for a delivery is cash going out, not a cost, so the
 * cost is counted when the goods are SOLD, and stock that is lost is a cost too.
 *
 * One row per day, from the database (`stock_costs_by_day`, migration 0018). The
 * reports use the same two numbers, so Home, Entries, Summary and the reports agree.
 */
export interface StockCostDay {
  date: IsoDate;
  /** What the goods sold that day cost (exact, batch by batch). */
  costOfSalesCents: number;
  /** Stock written off by an adjustment or a count (a hidden cost; negative when stock was found). */
  lossCents: number;
}

/** The ids that name the two stock costs in the summary lists (they are not categories). */
export const STOCK_SOLD_REF = "stock_sold";
export const STOCK_LOSSES_REF = "stock_losses";

/** The text (in `summary`) that names a stock cost, or null for a category. The Summary and the reports share it. */
export function stockCostMessageKey(ref: string): "stockSold" | "stockLosses" | null {
  if (ref === STOCK_SOLD_REF) return "stockSold";
  if (ref === STOCK_LOSSES_REF) return "stockLosses";
  return null;
}

/** The two numbers added up. */
export interface StockCostTotals {
  costOfSalesCents: number;
  lossCents: number;
}

export function sumStockCosts(days: readonly StockCostDay[]): StockCostTotals {
  let costOfSalesCents = 0;
  let lossCents = 0;
  for (const day of days) {
    costOfSalesCents += day.costOfSalesCents;
    lossCents += day.lossCents;
  }
  return { costOfSalesCents, lossCents };
}

/** The days that fall in one month ("2026-11"). */
export function stockCostsOfMonth(days: readonly StockCostDay[], month: string): StockCostDay[] {
  return days.filter((day) => monthOf(day.date) === month);
}

/** The days whose date is `date`. */
export function stockCostsOfDay(days: readonly StockCostDay[], date: IsoDate): StockCostDay[] {
  return days.filter((day) => day.date === date);
}
