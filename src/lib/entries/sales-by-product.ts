import type { IsoDate } from "@/lib/dates";
import type { Product } from "@/lib/products/product";

/**
 * "What you sold": the income entries of a period grouped by product, with what the
 * goods cost and the profit on them (spec D2 Home, D11 stock).
 *
 * Where the cost comes from, in this order:
 *   1. a shop that keeps stock: the exact cost of the batches the sale took from
 *      (`saleCosts`, read from the stock history);
 *   2. otherwise the product's own cost price times the quantity sold (an estimate);
 *   3. otherwise unknown: the sale counts in "sales" but not in "profit".
 *
 * This is the profit on the goods only. Rent, wages and other costs are not in it, so it is
 * never the same number as the day's profit on Home; the screen says so.
 */

/** The part of an entry this needs (a saved entry or one still waiting on the phone). */
export interface SoldEntry {
  /** The database id; `null` while the entry only exists on this phone. */
  id: string | null;
  type: "income" | "expense";
  entryDate: IsoDate;
  amountCents: number;
  productId?: string | null;
  quantity?: number | null;
  /** The quantity is in the product's loose unit (kg), not in packs (bags). */
  soldLoose?: boolean;
}

/** The product facts the cost estimate needs. */
export type CostedProduct = Pick<Product, "id" | "costCents" | "packSize">;

/** One product's sales (or all the sales that name no product). */
export interface SalesLine {
  /** The product id, or `null` for sales that name no product. */
  productId: string | null;
  /** How many sales (entries). */
  count: number;
  /** Sold in the product's own unit (bags). */
  quantity: number;
  /** Sold in the loose unit (kg). */
  looseQuantity: number;
  /** All the money taken. */
  salesCents: number;
  /** The money taken by the sales whose cost is known (profit = this − `costCents`). */
  knownSalesCents: number;
  /** What the sales with a known cost cost. */
  costCents: number;
  /** Sales whose cost is not known: they are left out of the profit. */
  unknownCount: number;
  /** Some of the cost is an estimate from the product's cost price, not from stock. */
  estimated: boolean;
}

export interface SalesSummary {
  lines: SalesLine[];
  totals: Omit<SalesLine, "productId" | "quantity" | "looseQuantity">;
}

/** The profit on the goods whose cost is known. */
export function lineProfit(line: Pick<SalesLine, "knownSalesCents" | "costCents">): number {
  return line.knownSalesCents - line.costCents;
}

/** True when every sale of the line has a known cost, so its profit is the whole truth. */
export function isComplete(line: Pick<SalesLine, "unknownCount" | "count">): boolean {
  return line.unknownCount === 0 && line.count > 0;
}

/** What `quantity` of a product costs by the product's cost price, or `null` when no cost price is set. */
export function estimateCost(product: CostedProduct | undefined, quantity: number, loose: boolean): number | null {
  if (!product || product.costCents <= 0) return null;
  const unitCost = loose && product.packSize ? product.costCents / product.packSize : product.costCents;
  return Math.round(unitCost * quantity);
}

function emptyLine(productId: string | null): SalesLine {
  return {
    productId,
    count: 0,
    quantity: 0,
    looseQuantity: 0,
    salesCents: 0,
    knownSalesCents: 0,
    costCents: 0,
    unknownCount: 0,
    estimated: false,
  };
}

/** Quantities have at most 3 decimals; adding them in floating point must not leave 0.30000000000000004. */
function roundQuantity(quantity: number): number {
  return Math.round(quantity * 1000) / 1000;
}

/**
 * Groups the income entries `keep` accepts by product. Biggest sales first; the sales
 * that name no product come last. Expenses are never part of it.
 */
export function summarizeSales(
  entries: readonly SoldEntry[],
  options: {
    /** The cost of each stock sale, by entry id. */
    saleCosts: ReadonlyMap<string, number>;
    products: ReadonlyMap<string, CostedProduct>;
    keep: (entry: SoldEntry) => boolean;
  },
): SalesSummary {
  const byProduct = new Map<string | null, SalesLine>();
  const totals = emptyLine(null);

  for (const entry of entries) {
    if (entry.type !== "income" || !options.keep(entry)) continue;

    const productId = entry.productId ?? null;
    const line = byProduct.get(productId) ?? emptyLine(productId);
    byProduct.set(productId, line);

    let cost: number | null = null;
    let estimated = false;
    if (productId) {
      const exact = entry.id ? options.saleCosts.get(entry.id) : undefined;
      if (exact !== undefined) {
        cost = exact;
      } else if (entry.quantity) {
        cost = estimateCost(options.products.get(productId), entry.quantity, Boolean(entry.soldLoose));
        estimated = cost !== null;
      }
    }

    for (const target of [line, totals]) {
      target.count += 1;
      target.salesCents += entry.amountCents;
      if (cost === null) {
        target.unknownCount += 1;
      } else {
        target.knownSalesCents += entry.amountCents;
        target.costCents += cost;
        if (estimated) target.estimated = true;
      }
    }
    if (entry.quantity) {
      if (entry.soldLoose) line.looseQuantity = roundQuantity(line.looseQuantity + entry.quantity);
      else line.quantity = roundQuantity(line.quantity + entry.quantity);
    }
  }

  const lines = [...byProduct.values()].sort((a, b) => {
    if ((a.productId === null) !== (b.productId === null)) return a.productId === null ? 1 : -1;
    return b.salesCents - a.salesCents;
  });

  return {
    lines,
    totals: {
      count: totals.count,
      salesCents: totals.salesCents,
      knownSalesCents: totals.knownSalesCents,
      costCents: totals.costCents,
      unknownCount: totals.unknownCount,
      estimated: totals.estimated,
    },
  };
}
