import type { IsoDate } from "@/lib/dates";
import { roundQuantity } from "./stock";

/** One load that still has stock, as the sale screen needs it (the Owner only: it carries the cost). */
export interface SaleBatch {
  id: string;
  productId: string;
  receivedOn: IsoDate;
  qtyLeft: number;
  looseLeft: number;
  /** What one pack cost, with the extra costs added. */
  costCents: number;
  priceCents: number;
  loosePriceCents: number | null;
  expiryDate: IsoDate | null;
}

export interface SaleRequest {
  quantity: number;
  /** Sold by the loose unit (kg) instead of whole packs (bags). */
  loose: boolean;
  /** The day of the sale: loads past their expiry date that day are skipped. */
  date: IsoDate;
  /** A load picked by hand, or `null` for "the oldest good one first". */
  batchId: string | null;
  openPacks: boolean;
  packSize: number | null;
  /** The product's loose price, used when a load has none of its own. */
  productLoosePriceCents: number | null;
}

export interface SaleLine {
  batchId: string;
  receivedOn: IsoDate;
  quantity: number;
  unitPriceCents: number;
}

export interface SaleQuote {
  /** The shelf holds what is asked for. */
  enough: boolean;
  /** A load needed for this sale has no price: the person has to type the amount. */
  missingPrice: boolean;
  totalCents: number;
  /** What the sold goods cost. */
  costCents: number;
  /** One line per load the sale takes from, oldest first. */
  lines: SaleLine[];
  /** What the whole product has on the shelf after this sale. */
  after: { qty: number; loose: number };
}

/** The loads a sale may use: the picked one, or every one that is not past its date. Keeps the order given (oldest first). */
export function eligibleBatches<Batch extends Pick<SaleBatch, "id" | "expiryDate">>(batches: readonly Batch[], date: IsoDate, batchId: string | null): Batch[] {
  return batches.filter((batch) => (batchId ? batch.id === batchId : batch.expiryDate === null || batch.expiryDate >= date));
}

/**
 * Works out a sale before it is saved, with the same steps as the database function
 * `record_sale`: open packs until there is enough loose stock, then take from the
 * oldest load first, each at its own price. So the screen shows the exact amount
 * that will be written down.
 *
 * `batches` are one product's loads, oldest first.
 */
export function quoteSale(batches: readonly SaleBatch[], request: SaleRequest): SaleQuote {
  const { quantity, loose, date, batchId, openPacks, packSize, productLoosePriceCents } = request;
  const shelf = batches.map((batch) => ({ ...batch }));
  const usable = eligibleBatches(shelf, date, batchId);

  if (loose && packSize !== null) {
    let have = roundQuantity(usable.reduce((sum, batch) => sum + batch.looseLeft, 0));
    while (openPacks && have < quantity) {
      const next = usable.find((batch) => batch.qtyLeft >= 1);
      if (!next) break;
      next.qtyLeft = roundQuantity(next.qtyLeft - 1);
      next.looseLeft = roundQuantity(next.looseLeft + packSize);
      have = roundQuantity(have + packSize);
    }
  }

  const lines: SaleLine[] = [];
  let need = quantity;
  let totalCents = 0;
  let costCents = 0;
  let missingPrice = false;

  for (const batch of usable) {
    if (need <= 0) break;
    const available = loose ? batch.looseLeft : batch.qtyLeft;
    if (available <= 0) continue;

    const take = Math.min(need, available);
    const unitPriceCents = loose ? (batch.loosePriceCents ?? productLoosePriceCents) : batch.priceCents;
    if (unitPriceCents === null) missingPrice = true;

    if (loose) batch.looseLeft = roundQuantity(batch.looseLeft - take);
    else batch.qtyLeft = roundQuantity(batch.qtyLeft - take);

    totalCents += Math.round(take * (unitPriceCents ?? 0));
    costCents += Math.round(take * (loose ? batch.costCents / (packSize ?? 1) : batch.costCents));
    lines.push({ batchId: batch.id, receivedOn: batch.receivedOn, quantity: take, unitPriceCents: unitPriceCents ?? 0 });
    need = roundQuantity(need - take);
  }

  return {
    enough: need <= 0,
    missingPrice,
    totalCents,
    costCents,
    lines,
    after: {
      qty: roundQuantity(shelf.reduce((sum, batch) => sum + batch.qtyLeft, 0)),
      loose: roundQuantity(shelf.reduce((sum, batch) => sum + batch.looseLeft, 0)),
    },
  };
}
