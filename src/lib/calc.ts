/**
 * All calculator maths (Part D1, code from Part F4.1).
 *
 * Rules for this file:
 * - Money is always whole cents (integers), never rupees with decimals.
 * - Percent is a plain number: 34 means 34%.
 * - Pure functions only: no React, no formatting, no browser APIs.
 *   That keeps every formula easy to unit test (see calc.test.ts).
 */

// ------------------------------------------------------------------ profit

export interface ProfitResult {
  profitCents: number;
  /** Sum of all costs. */
  costsCents: number;
  /** Profit ÷ Sales × 100. `null` when sales are 0 (no % without sales). */
  pct: number | null;
  isLoss: boolean;
}

/** Profit = Sales − Σ costs. Profit % = Profit ÷ Sales × 100 (only if Sales > 0). */
export function profit(salesCents: number, costsCents: readonly number[]): ProfitResult {
  const costs = costsCents.reduce((total, cost) => total + cost, 0);
  const profitCents = salesCents - costs;
  const pct = salesCents > 0 ? (profitCents / salesCents) * 100 : null;
  return { profitCents, costsCents: costs, pct, isLoss: profitCents < 0 };
}

/**
 * The cost that takes the biggest part of sales, for the profit page tip
 * ("Stock is 60% of your sales", Part D1 extra outputs).
 * Returns `null` when there are no sales or no costs.
 */
export function biggestCost<Key extends string>(
  salesCents: number,
  costs: readonly { key: Key; cents: number }[],
): { key: Key; pctOfSales: number } | null {
  if (salesCents <= 0) return null;

  const largest = costs.reduce<{ key: Key; cents: number } | null>(
    (best, cost) => (cost.cents > (best?.cents ?? 0) ? cost : best),
    null,
  );

  return largest ? { key: largest.key, pctOfSales: (largest.cents / salesCents) * 100 } : null;
}

// ------------------------------------------------------------------ margin

export interface MarginResult {
  /** Price − Cost for one item. */
  perItemCents: number;
  /** Per item × quantity. */
  totalCents: number;
  /** (Price − Cost) ÷ Price × 100. `null` when the price is 0. */
  marginPct: number | null;
  /** (Price − Cost) ÷ Cost × 100. `null` when the cost is 0. */
  markupPct: number | null;
}

export function margin(costCents: number, priceCents: number, qty = 1): MarginResult {
  const perItem = priceCents - costCents;
  return {
    perItemCents: perItem,
    totalCents: perItem * qty,
    marginPct: priceCents > 0 ? (perItem / priceCents) * 100 : null,
    markupPct: costCents > 0 ? (perItem / costCents) * 100 : null,
  };
}

// ----------------------------------------------------------- selling price

/**
 * markup: the % is added on top of the cost.
 * margin: the % is the share of the final price that is profit.
 */
export type PriceMode = "markup" | "margin";

/** Round the price up to the next Rs 5 (500 cents) or Rs 10 (1000 cents); 0 = no rounding. */
export type RoundTo = 0 | 500 | 1000;

/** Thrown when margin mode gets 100% or more (the price would be infinite). */
export class MarginTooHighError extends Error {
  constructor() {
    super("margin_too_high");
    this.name = "MarginTooHighError";
  }
}

/**
 * Markup: Price = Cost × (1 + p ÷ 100).
 * Margin: Price = Cost ÷ (1 − p ÷ 100), only for p < 100.
 */
export function sellingPrice(
  costCents: number,
  pct: number,
  mode: PriceMode = "markup",
  roundTo: RoundTo = 0,
): number {
  if (mode === "margin" && pct >= 100) throw new MarginTooHighError();

  let price = mode === "markup" ? costCents * (1 + pct / 100) : costCents / (1 - pct / 100);
  price = Math.round(price);
  if (roundTo) price = Math.ceil(price / roundTo) * roundTo;
  return price;
}

// -------------------------------------------------------------- break-even

/** A month has 26 open days by default (Part D1). */
export const DEFAULT_OPEN_DAYS = 26;

export interface BreakEvenResult {
  /** Sales needed each month to cover the fixed costs. */
  monthlyCents: number;
  /** Monthly ÷ open days. */
  dailyCents: number;
}

/**
 * Monthly = Fixed ÷ (Margin% ÷ 100). Daily = Monthly ÷ Days.
 * Returns `null` when the margin is 0 or less: with no margin you never break even.
 */
export function breakEven(
  fixedCents: number,
  marginPct: number,
  openDays = DEFAULT_OPEN_DAYS,
): BreakEvenResult | null {
  if (marginPct <= 0) return null;
  const monthly = Math.round(fixedCents / (marginPct / 100));
  return { monthlyCents: monthly, dailyCents: Math.round(monthly / openDays) };
}

// ------------------------------------------------------------ price slider

/** The price slider moves the markup from 0% to 200% in 1% steps (D1.1). */
export const SLIDER_MIN_PCT = 0;
export const SLIDER_MAX_PCT = 200;
export const SLIDER_STEP_PCT = 1;

/** Keeps a typed or dragged number inside the slider's range, in whole percents. */
export function clampSliderPct(pct: number): number {
  if (!Number.isFinite(pct)) return SLIDER_MIN_PCT;
  return Math.min(SLIDER_MAX_PCT, Math.max(SLIDER_MIN_PCT, Math.round(pct)));
}

// ---------------------------------------------------------------- discount

export interface DiscountResult {
  /** Price × (1 − discount ÷ 100), whole cents. */
  newPriceCents: number;
  /** Profit per item at the full price. */
  profitBeforeCents: number;
  /** Profit per item at the discounted price (negative when it is below cost). */
  profitAfterCents: number;
  /** Profit after × quantity. */
  totalProfitAfterCents: number;
  /** Profit after ÷ new price × 100. `null` when the new price is 0. */
  marginAfterPct: number | null;
  /** The discounted price is below the cost: show "Loss", never a sales target. */
  isLoss: boolean;
  /**
   * How many more items you must sell, in %, to keep the same total profit:
   * (profit before ÷ profit after − 1) × 100. `null` when it makes no sense:
   * the discount leaves no profit (loss or zero), or there was no profit to keep.
   */
  extraSalesPct: number | null;
}

/**
 * "What if I give a discount?" (D1.1).
 * The discount is clamped to 0–100%; a discount of 100% gives the item away.
 */
export function discountImpact(
  costCents: number,
  priceCents: number,
  discountPct: number,
  qty = 1,
): DiscountResult {
  const discount = Math.min(100, Math.max(0, discountPct));
  const newPrice = Math.round(priceCents * (1 - discount / 100));
  const before = priceCents - costCents;
  const after = newPrice - costCents;

  return {
    newPriceCents: newPrice,
    profitBeforeCents: before,
    profitAfterCents: after,
    totalProfitAfterCents: after * qty,
    marginAfterPct: newPrice > 0 ? (after / newPrice) * 100 : null,
    isLoss: after < 0,
    extraSalesPct: before > 0 && after > 0 ? (before / after - 1) * 100 : null,
  };
}

// --------------------------------------------------------------------- VAT

export interface VatSplit {
  /** The price without VAT. */
  netCents: number;
  /** The VAT part. Always gross − net, so the two add up exactly. */
  vatCents: number;
  /** The price with VAT. */
  grossCents: number;
}

/** Price without VAT → price with VAT. */
export function addVat(netCents: number, vatPct: number): VatSplit {
  const gross = Math.round(netCents * (1 + vatPct / 100));
  return { netCents, vatCents: gross - netCents, grossCents: gross };
}

/** Price with VAT → price without VAT: Net = Price ÷ (1 + VAT ÷ 100). */
export function removeVat(grossCents: number, vatPct: number): VatSplit {
  const net = Math.round(grossCents / (1 + vatPct / 100));
  return { netCents: net, vatCents: grossCents - net, grossCents };
}

export interface MarginWithVatResult extends VatSplit {
  /** Net price − cost, per item. VAT is never counted as profit. */
  profitCents: number;
  /** Profit ÷ net price × 100. `null` when the net price is 0. */
  marginPct: number | null;
  /** Profit ÷ cost × 100. `null` when the cost is 0. */
  markupPct: number | null;
}

/**
 * Margin when VAT is involved (D1.1). The cost is without VAT. The margin is
 * worked out on the net price, because the VAT belongs to the tax office.
 */
export function marginWithVat(
  costCents: number,
  priceCents: number,
  vatPct: number,
  priceIncludesVat: boolean,
): MarginWithVatResult {
  const split = priceIncludesVat ? removeVat(priceCents, vatPct) : addVat(priceCents, vatPct);
  const result = margin(costCents, split.netCents);
  return {
    ...split,
    profitCents: result.perItemCents,
    marginPct: result.marginPct,
    markupPct: result.markupPct,
  };
}

// ------------------------------------------------------------ low-margin alert

/** A shop's own limit for "low" starts at 10% (D1.1). */
export const DEFAULT_LOW_MARGIN_PCT = 10;

export type MarginAlertLevel = "loss" | "low";

export interface MarginAlert {
  level: MarginAlertLevel;
  /** (Price − Cost) ÷ Price × 100; negative for a loss. */
  marginPct: number;
}

/**
 * Red "Loss" when the price is below the cost, amber "Low" when the margin is
 * under the shop's limit, `null` when all is well. A product with no price has
 * nothing to judge. Same rule as the database function `low_margin_products()`.
 */
export function marginAlert(
  costCents: number,
  priceCents: number,
  limitPct: number = DEFAULT_LOW_MARGIN_PCT,
): MarginAlert | null {
  if (priceCents <= 0) return null;
  const marginPct = ((priceCents - costCents) / priceCents) * 100;
  if (priceCents < costCents) return { level: "loss", marginPct };
  return marginPct < limitPct ? { level: "low", marginPct } : null;
}
