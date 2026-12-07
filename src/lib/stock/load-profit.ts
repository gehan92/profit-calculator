/**
 * What a load of stock will earn, shown while the Stock in form is typed (spec D11
 * "real cost shown live, selling prices with margin shown live"): for one pack and,
 * when packs are opened, for one loose unit.
 */

export interface LoadPrices {
  quantity: number;
  /** What one pack cost on the bill. */
  unitCostCents: number;
  /** Transport or labour. */
  extraCents: number;
  extraPer: "unit" | "load";
  priceCents: number;
  /** Loose units in one pack, or `null` when it is not sold loose. */
  packSize: number | null;
  loosePriceCents: number | null;
}

export interface UnitProfit {
  costCents: number;
  /** `null` until a selling price is typed. */
  priceCents: number | null;
  profitCents: number | null;
  /** Profit as a share of the selling price. */
  marginPct: number | null;
}

export interface LoadProfit {
  pack: UnitProfit;
  loose: UnitProfit | null;
  /** What one pack earns when it is all sold loose. */
  packSoldLooseCents: number | null;
  /** A selling price is under the cost. */
  belowCost: boolean;
}

/** The real cost of one pack: the bill price plus its share of the extra cost (rounded like the database does). */
export function realUnitCostCents(load: Pick<LoadPrices, "quantity" | "unitCostCents" | "extraCents" | "extraPer">): number {
  const share = load.extraPer === "unit" ? load.extraCents : load.quantity > 0 ? load.extraCents / load.quantity : 0;
  return load.unitCostCents + Math.round(share);
}

function unitProfit(costCents: number, priceCents: number | null): UnitProfit {
  if (priceCents === null || priceCents <= 0) return { costCents, priceCents: null, profitCents: null, marginPct: null };
  const profitCents = priceCents - costCents;
  return { costCents, priceCents, profitCents, marginPct: (profitCents / priceCents) * 100 };
}

export function loadProfit(load: LoadPrices): LoadProfit {
  const packCost = realUnitCostCents(load);
  const pack = unitProfit(packCost, load.priceCents);
  const size = load.packSize !== null && load.packSize > 0 ? load.packSize : null;
  const loose = size === null ? null : unitProfit(Math.round(packCost / size), load.loosePriceCents);

  return {
    pack,
    loose,
    packSoldLooseCents: size !== null && loose?.priceCents ? Math.round(loose.priceCents * size) - packCost : null,
    belowCost: (pack.profitCents ?? 0) < 0 || (loose?.profitCents ?? 0) < 0,
  };
}
