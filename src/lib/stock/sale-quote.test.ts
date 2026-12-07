import { describe, expect, it } from "vitest";
import { quoteSale, type SaleBatch, type SaleRequest } from "./sale-quote";

const rs = (rupees: number) => Math.round(rupees * 100);

const batch = (id: string, overrides: Partial<SaleBatch> = {}): SaleBatch => ({
  id, productId: "urea", receivedOn: "2026-12-01", qtyLeft: 10, looseLeft: 0, costCents: rs(10_720),
  priceCents: rs(11_200), loosePriceCents: rs(240), expiryDate: null, ...overrides,
});

const request = (overrides: Partial<SaleRequest> = {}): SaleRequest => ({
  quantity: 1, loose: false, date: "2026-12-07", batchId: null, openPacks: true, packSize: 50, productLoosePriceCents: rs(240), ...overrides,
});

describe("quoteSale", () => {
  it("sells whole bags at the load's price", () => {
    const quote = quoteSale([batch("a")], request({ quantity: 2 }));
    expect(quote).toMatchObject({ enough: true, totalCents: rs(22_400), costCents: rs(21_440), after: { qty: 8, loose: 0 } });
  });

  it("takes the old bags first, each at its own price (spec D11 example)", () => {
    const old = batch("old", { qtyLeft: 9, priceCents: rs(11_100) });
    const fresh = batch("new", { receivedOn: "2026-12-05", qtyLeft: 100, priceCents: rs(11_600) });
    const quote = quoteSale([old, fresh], request({ quantity: 12 }));
    expect(quote.totalCents).toBe(rs(134_700));
    expect(quote.lines.map((line) => [line.batchId, line.quantity, line.unitPriceCents])).toEqual([
      ["old", 9, rs(11_100)],
      ["new", 3, rs(11_600)],
    ]);
  });

  it("opens a bag by itself for a kg sale and says what is left", () => {
    const quote = quoteSale([batch("a", { qtyLeft: 9 })], request({ quantity: 7, loose: true }));
    expect(quote).toMatchObject({ enough: true, totalCents: rs(1_680), after: { qty: 8, loose: 43 } });
    // 7 kg × Rs 214.40
    expect(quote.costCents).toBe(rs(1_500.8));
  });

  it("does not open a bag when Open packs is off", () => {
    const quote = quoteSale([batch("a")], request({ quantity: 7, loose: true, openPacks: false }));
    expect(quote).toMatchObject({ enough: false, after: { qty: 10, loose: 0 } });
  });

  it("says when there is not enough", () => {
    expect(quoteSale([batch("a", { qtyLeft: 3 })], request({ quantity: 4 })).enough).toBe(false);
    expect(quoteSale([], request()).enough).toBe(false);
  });

  it("skips an expired load, but sells it when it is picked by hand", () => {
    const expired = batch("expired", { expiryDate: "2026-12-01", priceCents: rs(9_000) });
    const good = batch("good", { receivedOn: "2026-12-03" });
    expect(quoteSale([expired, good], request()).lines.map((line) => line.batchId)).toEqual(["good"]);
    expect(quoteSale([expired, good], request({ batchId: "expired" })).totalCents).toBe(rs(9_000));
  });

  it("sells only from the picked load, and still counts the whole shelf afterwards", () => {
    const quote = quoteSale([batch("a", { qtyLeft: 2 }), batch("b", { qtyLeft: 5, priceCents: rs(11_600) })], request({ quantity: 3, batchId: "b" }));
    expect(quote).toMatchObject({ enough: true, totalCents: rs(34_800), after: { qty: 4, loose: 0 } });
  });

  it("uses the product's kg price when a load has none, and says when nobody has one", () => {
    const noLoosePrice = batch("a", { loosePriceCents: null });
    expect(quoteSale([noLoosePrice], request({ quantity: 2, loose: true })).totalCents).toBe(rs(480));
    expect(quoteSale([noLoosePrice], request({ quantity: 2, loose: true, productLoosePriceCents: null })).missingPrice).toBe(true);
  });

  it("does not change the loads it was given", () => {
    const loads = [batch("a")];
    quoteSale(loads, request({ quantity: 7, loose: true }));
    expect(loads[0]).toMatchObject({ qtyLeft: 10, looseLeft: 0 });
  });
});
