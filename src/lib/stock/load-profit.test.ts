import { describe, expect, it } from "vitest";
import { loadProfit, realUnitCostCents, type LoadPrices } from "./load-profit";

const rs = (rupees: number) => Math.round(rupees * 100);

const urea: LoadPrices = {
  quantity: 10, unitCostCents: rs(10_700), extraCents: rs(20), extraPer: "unit", priceCents: rs(11_200), packSize: 50, loosePriceCents: rs(240),
};

describe("loadProfit", () => {
  it("works out a bag and a kg (urea: Rs 214.40 a kg)", () => {
    const result = loadProfit(urea);
    expect(result.pack).toMatchObject({ costCents: rs(10_720), priceCents: rs(11_200), profitCents: rs(480) });
    expect(result.loose).toMatchObject({ costCents: rs(214.4), priceCents: rs(240), profitCents: rs(25.6) });
    expect(result.packSoldLooseCents).toBe(rs(1_280));
    expect(result.belowCost).toBe(false);
  });

  it("shares a whole-load transport cost over the packs", () => {
    expect(realUnitCostCents({ quantity: 10, unitCostCents: rs(10_700), extraCents: rs(200), extraPer: "load" })).toBe(rs(10_720));
    // Until the quantity is typed the share is not known.
    expect(realUnitCostCents({ quantity: 0, unitCostCents: rs(10_700), extraCents: rs(200), extraPer: "load" })).toBe(rs(10_700));
  });

  it("warns when a price is under the cost", () => {
    expect(loadProfit({ ...urea, priceCents: rs(10_000) }).belowCost).toBe(true);
    expect(loadProfit({ ...urea, loosePriceCents: rs(200) }).belowCost).toBe(true);
  });

  it("shows no profit before a price is typed, and no kg line for a pack that is not opened", () => {
    expect(loadProfit({ ...urea, priceCents: 0 }).pack.profitCents).toBeNull();
    expect(loadProfit({ ...urea, packSize: null }).loose).toBeNull();
    expect(loadProfit({ ...urea, loosePriceCents: null }).packSoldLooseCents).toBeNull();
  });
});
