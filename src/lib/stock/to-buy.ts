import type { IsoDate } from "@/lib/dates";
import type { StockLevel } from "./stock";

/** What the shop paid the last time it bought a product (the newest real stock in, or the opening stock when that is all there is). */
export interface LastBuy {
  productId: string;
  supplierId: string | null;
  /** What one pack cost, with the extra costs added. */
  costCents: number;
  receivedOn: IsoDate;
}

/** One product on the To buy list (spec D11 "To buy list"). */
export interface ToBuyItem {
  productId: string;
  name: string;
  unit: string;
  looseUnit: StockLevel["looseUnit"];
  /** Whole packs left. */
  qty: number;
  /** Loose units left from opened packs. */
  loose: number;
  /** Nothing left at all. */
  out: boolean;
  lastCostCents: number | null;
  lastSupplier: string | null;
  lastBoughtOn: IsoDate | null;
}

/** Nothing left of the product, neither whole packs nor loose units. */
export function isOutOfStock(level: Pick<StockLevel, "qty" | "loose">): boolean {
  return level.qty <= 0 && level.loose <= 0;
}

/**
 * The products to buy: everything at or under its low-stock level, and everything
 * that has run out. Those that ran out come first, then by name; each carries the
 * last buying price and supplier so the order can be made without looking them up.
 */
export function buildToBuyList(
  levels: readonly StockLevel[],
  lastBuys: readonly LastBuy[],
  supplierNames: ReadonlyMap<string, string>,
): ToBuyItem[] {
  const lastOf = new Map(lastBuys.map((buy) => [buy.productId, buy]));

  return levels
    .filter((level) => level.low || isOutOfStock(level))
    .map((level): ToBuyItem => {
      const last = lastOf.get(level.productId) ?? null;
      return {
        productId: level.productId,
        name: level.name,
        unit: level.unit,
        looseUnit: level.looseUnit,
        qty: level.qty,
        loose: level.loose,
        out: isOutOfStock(level),
        lastCostCents: last?.costCents ?? null,
        lastSupplier: last?.supplierId ? (supplierNames.get(last.supplierId) ?? null) : null,
        lastBoughtOn: last?.receivedOn ?? null,
      };
    })
    .toSorted((a, b) => Number(b.out) - Number(a.out) || a.name.localeCompare(b.name));
}

/** The newest buy of each product from rows already ordered newest first (real stock in before opening stock). */
export function firstPerProduct<Row extends { productId: string }>(rows: readonly Row[]): Row[] {
  const seen = new Set<string>();
  const result: Row[] = [];
  for (const row of rows) {
    if (seen.has(row.productId)) continue;
    seen.add(row.productId);
    result.push(row);
  }
  return result;
}
