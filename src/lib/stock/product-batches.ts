import type { IsoDate } from "@/lib/dates";
import { eligibleBatches, type SaleBatch } from "./sale-quote";

/**
 * One product's loads of stock, for the Products table: what is left of each
 * delivery, bought for how much and sold for how much. Pure, so it is tested
 * without a screen.
 */

/** The loads of every product, grouped by product. Each group keeps the order given (oldest first). */
export function groupBatchesByProduct(batches: readonly SaleBatch[] | null): ReadonlyMap<string, readonly SaleBatch[]> {
  const grouped = new Map<string, SaleBatch[]>();
  for (const batch of batches ?? []) {
    const list = grouped.get(batch.productId);
    if (list) list.push(batch);
    else grouped.set(batch.productId, [batch]);
  }
  return grouped;
}

/** A load whose date has passed: a sale never takes from it unless it is picked by hand. */
export function isExpiredBatch(batch: Pick<SaleBatch, "expiryDate">, today: IsoDate): boolean {
  return batch.expiryDate !== null && batch.expiryDate < today;
}

/**
 * The load the next sale takes from, the same way `record_sale` picks it: the oldest
 * one that is not past its date and has whole packs left (loose stock only when there
 * are no whole packs anywhere). `null` when nothing can be sold.
 *
 * `batches` are one product's loads, oldest first.
 */
export function sellsFirstBatchId(batches: readonly SaleBatch[], today: IsoDate): string | null {
  const usable = eligibleBatches(batches, today, null);
  return (usable.find((batch) => batch.qtyLeft > 0) ?? usable.find((batch) => batch.looseLeft > 0))?.id ?? null;
}

/** The profit of one pack of a load, or `null` while the load has no selling price yet. */
export function batchProfitCents(batch: Pick<SaleBatch, "costCents" | "priceCents">): number | null {
  return batch.priceCents > 0 ? batch.priceCents - batch.costCents : null;
}
