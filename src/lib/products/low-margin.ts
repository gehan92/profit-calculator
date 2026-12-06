import type { MarginAlertLevel } from "@/lib/calc";

/**
 * The low-margin alert (D1.1, switch `low_margin_alert`): products at a loss or
 * under the shop's own limit. The database function `low_margin_products()` makes
 * the list for the Home card; `marginAlert()` in `lib/calc.ts` gives the badge on
 * each Products row. Both use the same rule (a price below cost is a loss, a margin
 * under the limit is low).
 */

/** The limit is from 0 up to (not including) 100, in %. */
export const LOW_MARGIN_MAX_PCT = 99.99;

export interface LowMarginProduct {
  id: string;
  name: string;
  /** Rounded to one decimal; negative for a loss. */
  marginPct: number;
  level: MarginAlertLevel;
}

/** A row of `low_margin_products()` as the database sends it. */
export interface LowMarginRow {
  id: string;
  name: string;
  margin_pct: number;
  level: string;
}

export function toLowMarginProduct(row: LowMarginRow): LowMarginProduct {
  return {
    id: row.id,
    name: row.name,
    marginPct: Number(row.margin_pct),
    level: row.level === "loss" ? "loss" : "low",
  };
}
