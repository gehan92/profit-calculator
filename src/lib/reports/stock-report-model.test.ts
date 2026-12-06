import { describe, expect, it } from "vitest";
import type { StockMovement } from "@/lib/stock/stock";
import {
  buildStockBatchProfitReport,
  buildStockCountReport,
  buildStockExpiryReport,
  buildStockLossesReport,
  buildStockMovementReport,
  buildStockOnHandReport,
  buildStockPurchaseReport,
  buildStockSlowReport,
  daysBetween,
  isLossLine,
  NO_STOCK_FILTERS,
  personOf,
  stockDaysOf,
  type StockUnits,
} from "./stock-report-model";

const rs = (n: number) => n * 100;
const OWNER = "owner-1";

const units = new Map<string, StockUnits>([
  ["urea", { unit: "bag", looseUnit: "kg" }],
  ["seed", { unit: "packet", looseUnit: null }],
]);
const names = new Map([
  ["urea", "Urea"],
  ["seed", "Seed"],
]);

let nextId = 1;
/** One line of the stock history, with the fields a test does not care about filled in. */
function movement(over: Partial<StockMovement>): StockMovement {
  return {
    id: nextId++,
    productId: "urea",
    batchId: "batch-1",
    kind: "adjust",
    reason: null,
    qty: 0,
    looseQty: 0,
    valueCents: 0,
    amountCents: null,
    entryId: null,
    supplierId: null,
    billNo: null,
    note: null,
    correctsId: null,
    happenedOn: "2026-11-10",
    createdAt: "2026-11-10T08:00:00Z",
    ...over,
  };
}

const november = { start: "2026-11-01", end: "2026-11-30" } as const;

describe("daysBetween and stockDaysOf", () => {
  it("counts whole days, forwards and backwards", () => {
    expect(daysBetween("2026-11-01", "2026-11-14")).toBe(13);
    expect(daysBetween("2026-11-14", "2026-11-01")).toBe(-13);
    expect(daysBetween("2026-02-28", "2026-03-01")).toBe(1);
  });

  it("knows 30, 60 and 90 days and nothing else", () => {
    expect(stockDaysOf({ start: "2026-10-15", end: "2026-11-14" })).toBe(30);
    expect(stockDaysOf({ start: "2026-09-15", end: "2026-11-14" })).toBe(60);
    expect(stockDaysOf({ start: "2026-11-14", end: "2027-02-12" })).toBe(90);
    expect(stockDaysOf({ start: "2026-11-01", end: "2026-11-30" })).toBeNull();
  });
});

describe("personOf", () => {
  it("tells the owner from somebody else, and says nothing when it is not known", () => {
    expect(personOf(OWNER, OWNER)).toBe("owner");
    expect(personOf("someone-else", OWNER)).toBe("staff");
    expect(personOf(null, OWNER)).toBeNull();
  });
});

describe("Stock on hand", () => {
  const report = buildStockOnHandReport({
    asOf: "2026-11-14",
    rows: [
      { productId: "seed", name: "Seed", qty: 10, loose: 0, valueCents: rs(1_000) },
      { productId: "urea", name: "Urea", qty: 96, loose: 43, valueCents: rs(3_000) },
    ],
    units,
  });

  it("lists the most valuable product first, with its units", () => {
    expect(report.lines.map((line) => line.name)).toEqual(["Urea", "Seed"]);
    expect(report.lines[0]).toMatchObject({ qty: 96, loose: 43, unit: "bag", looseUnit: "kg" });
    expect(report.lines[1]).toMatchObject({ unit: "packet", looseUnit: null });
  });

  it("adds the value up and gives each product its share", () => {
    expect(report.totalValueCents).toBe(rs(4_000));
    expect(report.lines[0]!.sharePct).toBeCloseTo(75);
    expect(report.lines[1]!.sharePct).toBeCloseTo(25);
  });

  it("is one day long", () => {
    expect(report.period).toEqual({ start: "2026-11-14", end: "2026-11-14" });
  });

  it("is empty, with no shares to divide, when there is no stock", () => {
    const empty = buildStockOnHandReport({ asOf: "2026-11-14", rows: [], units });
    expect(empty.lines).toEqual([]);
    expect(empty.totalValueCents).toBe(0);
  });

  it("does not divide by zero when the stock is worth nothing", () => {
    const free = buildStockOnHandReport({ asOf: "2026-11-14", rows: [{ productId: "seed", name: "Seed", qty: 2, loose: 0, valueCents: 0 }], units });
    expect(free.lines[0]!.sharePct).toBe(0);
  });

  it("counts a product it has no units for as pieces", () => {
    const unknown = buildStockOnHandReport({ asOf: "2026-11-14", rows: [{ productId: "x", name: "X", qty: 1, loose: 0, valueCents: 100 }], units });
    expect(unknown.lines[0]).toMatchObject({ unit: "piece", looseUnit: null });
  });
});

describe("Stock movement", () => {
  const lines = [
    movement({ id: 30, kind: "sale", qty: -2, valueCents: -rs(2_000), amountCents: rs(2_600) }),
    movement({ id: 10, kind: "in", qty: 100, valueCents: rs(10_000), supplierId: "s1", billNo: "A-7" }),
    movement({ id: 40, kind: "adjust", reason: "damaged", qty: -1, valueCents: -rs(1_000) }),
    movement({ id: 50, kind: "count", reason: "count_difference", qty: 1, valueCents: rs(500) }),
  ];
  const report = buildStockMovementReport({
    period: november,
    filters: NO_STOCK_FILTERS,
    movements: lines,
    truncated: false,
    productNames: names,
    units,
    supplierNames: new Map([["s1", "Lanka Agro"]]),
  });

  it("puts the oldest line first, whatever order it arrived in", () => {
    expect(report.lines.map((line) => line.id)).toEqual([10, 30, 40, 50]);
  });

  it("puts a line written down late for an earlier day on that day, not at the end", () => {
    const late = buildStockMovementReport({
      period: november,
      filters: NO_STOCK_FILTERS,
      movements: [movement({ id: 1, happenedOn: "2026-11-20" }), movement({ id: 2, happenedOn: "2026-11-03" }), movement({ id: 3, happenedOn: "2026-11-03" })],
      truncated: false,
      productNames: names,
      units,
      supplierNames: new Map(),
    });
    expect(late.lines.map((line) => line.id)).toEqual([2, 3, 1]);
  });

  it("names the supplier and keeps the bill number", () => {
    expect(report.lines[0]).toMatchObject({ supplierName: "Lanka Agro", billNo: "A-7", productName: "Urea", unit: "bag" });
  });

  it("totals what came in, what sold (at cost and for money), what was lost and what was found", () => {
    expect(report.receivedCents).toBe(rs(10_000));
    expect(report.soldCostCents).toBe(rs(2_000));
    expect(report.soldCents).toBe(rs(2_600));
    expect(report.lossesCents).toBe(rs(1_000));
    expect(report.gainsCents).toBe(rs(500));
  });

  it("counts the lines of each kind", () => {
    expect(report.countsByKind).toMatchObject({ in: 1, sale: 1, adjust: 1, count: 1 });
  });

  it("carries the filters and the 'not complete' flag", () => {
    const filtered = buildStockMovementReport({
      period: november,
      filters: { ...NO_STOCK_FILTERS, kind: "sale" },
      movements: [],
      truncated: true,
      productNames: names,
      units,
      supplierNames: new Map(),
    });
    expect(filtered.filters.kind).toBe("sale");
    expect(filtered.truncated).toBe(true);
    expect(filtered.lines).toEqual([]);
  });
});

describe("Purchase report", () => {
  const rows = [
    { batchId: "b2", productId: "seed", receivedOn: "2026-11-12", qtyIn: 20, unitCostCents: rs(50), totalCents: rs(1_000), paidCents: rs(1_000), supplierId: null, billNo: null },
    { batchId: "b1", productId: "urea", receivedOn: "2026-11-05", qtyIn: 100, unitCostCents: rs(100), totalCents: rs(10_000), paidCents: rs(4_000), supplierId: "s1", billNo: "A-7" },
    { batchId: "b3", productId: "urea", receivedOn: "2026-11-20", qtyIn: 10, unitCostCents: rs(100), totalCents: rs(1_000), paidCents: rs(1_500), supplierId: "s1", billNo: null },
  ];
  const report = buildStockPurchaseReport({
    period: november,
    rows,
    truncated: false,
    productNames: names,
    units,
    supplierNames: new Map([["s1", "Lanka Agro"]]),
  });

  it("lists the oldest purchase first", () => {
    expect(report.lines.map((line) => line.batchId)).toEqual(["b1", "b2", "b3"]);
  });

  it("works out what is still owed, and never less than nothing", () => {
    expect(report.lines[0]!.owedCents).toBe(rs(6_000));
    expect(report.lines[2]!.owedCents).toBe(0);
    expect(report.owedCents).toBe(rs(6_000));
  });

  it("adds up what was bought and what was paid", () => {
    expect(report.totalCents).toBe(rs(12_000));
    expect(report.paidCents).toBe(rs(6_500));
  });

  it("groups by supplier, the biggest spend first, with loads bought from nobody on their own", () => {
    expect(report.suppliers).toHaveLength(2);
    expect(report.suppliers[0]).toMatchObject({ supplierId: "s1", name: "Lanka Agro", loads: 2, totalCents: rs(11_000), owedCents: rs(6_000) });
    expect(report.suppliers[1]).toMatchObject({ supplierId: null, name: null, loads: 1, totalCents: rs(1_000) });
  });
});

describe("Batch profit", () => {
  const report = buildStockBatchProfitReport({
    period: november,
    rows: [
      { batchId: "new", productId: "urea", product: "Urea", receivedOn: "2026-11-10", unitCostCents: rs(110), priceCents: rs(150), packsSold: 5, looseSold: 0, salesCents: rs(750), costOfSalesCents: rs(550), profitCents: rs(200) },
      { batchId: "old", productId: "urea", product: "Urea", receivedOn: "2026-10-01", unitCostCents: rs(100), priceCents: rs(150), packsSold: 10, looseSold: 4, salesCents: rs(1_500), costOfSalesCents: rs(1_000), profitCents: rs(500) },
      { batchId: "free", productId: null, product: "Gift", receivedOn: "2026-11-02", unitCostCents: 0, priceCents: 0, packsSold: 1, looseSold: 0, salesCents: 0, costOfSalesCents: 0, profitCents: 0 },
    ],
    units,
  });

  it("lists by product, the oldest batch first", () => {
    expect(report.lines.map((line) => line.batchId)).toEqual(["free", "old", "new"]);
  });

  it("gives each batch its margin, and none when nothing was sold for money", () => {
    const [free, old] = report.lines;
    expect(free!.marginPct).toBeNull();
    expect(old!.marginPct).toBeCloseTo(33.33, 1);
  });

  it("adds sales, cost and profit up", () => {
    expect(report.salesCents).toBe(rs(2_250));
    expect(report.costCents).toBe(rs(1_550));
    expect(report.profitCents).toBe(rs(700));
    expect(report.marginPct).toBeCloseTo(31.11, 1);
  });
});

describe("Slow-moving stock", () => {
  const report = buildStockSlowReport({
    asOf: "2026-11-14",
    days: 60,
    rows: [
      { productId: "seed", name: "Seed", qty: 3, loose: 0, valueCents: rs(500), lastSold: null },
      { productId: "urea", name: "Urea", qty: 3, loose: 0, valueCents: rs(3_000), lastSold: "2026-08-15" },
    ],
    units,
  });

  it("puts the most money stuck first", () => {
    expect(report.lines.map((line) => line.name)).toEqual(["Urea", "Seed"]);
    expect(report.stuckCents).toBe(rs(3_500));
  });

  it("says how long it has been, and nothing for a product that never sold", () => {
    expect(report.lines[0]!.daysSince).toBe(91);
    expect(report.lines[1]!.daysSince).toBeNull();
  });

  it("reaches back from the day to the number of days chosen", () => {
    expect(report.period).toEqual({ start: "2026-09-15", end: "2026-11-14" });
    expect(report.days).toBe(60);
  });
});

describe("Expiry report", () => {
  const report = buildStockExpiryReport({
    asOf: "2026-11-14",
    days: 30,
    rows: [
      { batchId: "b3", productId: "urea", product: "Urea", expiryDate: "2026-12-01", qty: 2, loose: 0, valueCents: rs(200), status: "soon" },
      { batchId: "b1", productId: "seed", product: "Seed", expiryDate: "2026-10-30", qty: 5, loose: 0, valueCents: rs(500), status: "expired" },
      { batchId: "b2", productId: "urea", product: "Urea", expiryDate: "2026-11-16", qty: 1, loose: 20, valueCents: rs(150), status: "soon" },
      { batchId: "b0", productId: "urea", product: "Urea", expiryDate: "2026-09-01", qty: 1, loose: 0, valueCents: rs(100), status: "expired" },
    ],
    units,
  });

  it("splits the expired from the ones expiring soon", () => {
    expect(report.expired.map((line) => line.batchId)).toEqual(["b0", "b1"]);
    expect(report.soon.map((line) => line.batchId)).toEqual(["b2", "b3"]);
  });

  it("says how many days are left, negative once the date has passed", () => {
    expect(report.expired[1]!.daysLeft).toBe(-15);
    expect(report.soon[0]!.daysLeft).toBe(2);
  });

  it("adds up the money in each group and looks ahead from the day", () => {
    expect(report.expiredCents).toBe(rs(600));
    expect(report.soonCents).toBe(rs(350));
    expect(report.period).toEqual({ start: "2026-11-14", end: "2026-12-14" });
  });
});

describe("Losses report", () => {
  it("knows which history lines are losses", () => {
    expect(isLossLine({ kind: "adjust", reason: "damaged" })).toBe(true);
    expect(isLossLine({ kind: "adjust", reason: "expired" })).toBe(true);
    expect(isLossLine({ kind: "adjust", reason: "lost" })).toBe(true);
    expect(isLossLine({ kind: "adjust", reason: "own_use" })).toBe(true);
    expect(isLossLine({ kind: "count", reason: "count_difference" })).toBe(true);
    // Finding stock, fixing a mistake, selling and buying are not losses.
    expect(isLossLine({ kind: "adjust", reason: "found" })).toBe(false);
    expect(isLossLine({ kind: "adjust", reason: "mistake" })).toBe(false);
    expect(isLossLine({ kind: "adjust", reason: "returned_to_supplier" })).toBe(false);
    expect(isLossLine({ kind: "sale", reason: null })).toBe(false);
    expect(isLossLine({ kind: "in", reason: null })).toBe(false);
  });

  const damaged = movement({ id: 1, kind: "adjust", reason: "damaged", qty: -2, valueCents: -rs(200) });
  const lost = movement({ id: 2, kind: "adjust", reason: "lost", qty: -1, valueCents: -rs(100) });
  const countMissing = movement({ id: 3, kind: "count", reason: "count_difference", qty: -1, valueCents: -rs(100) });
  const countExtra = movement({ id: 4, kind: "count", reason: "count_difference", qty: 1, valueCents: rs(40) });
  const mistake = movement({ id: 5, kind: "adjust", reason: "damaged", qty: -9, valueCents: -rs(900) });
  const fix = movement({ id: 6, kind: "adjust", reason: "mistake", qty: 9, valueCents: rs(900), correctsId: 5 });

  const report = buildStockLossesReport({
    period: november,
    changes: [damaged, lost, countMissing, countExtra, mistake, fix].map((line, index) => ({ movement: line, createdBy: index === 1 ? "someone-else" : OWNER })),
    corrected: new Set([5]),
    ownerId: OWNER,
    truncated: false,
    productNames: names,
    units,
  });

  it("leaves out a mistake that was fixed, and the fix", () => {
    expect(report.lines.map((line) => line.id)).toEqual([1, 2, 3, 4]);
  });

  it("puts the lines in the order of their days", () => {
    const early = movement({ id: 9, kind: "adjust", reason: "lost", qty: -1, valueCents: -rs(100), happenedOn: "2026-11-01" });
    const ordered = buildStockLossesReport({
      period: november,
      changes: [{ movement: damaged, createdBy: OWNER }, { movement: early, createdBy: OWNER }],
      corrected: new Set(),
      ownerId: OWNER,
      truncated: false,
      productNames: names,
      units,
    });
    expect(ordered.lines.map((line) => line.id)).toEqual([9, 1]);
  });

  it("calls a count's difference by its own name", () => {
    expect(report.lines[2]!.reason).toBe("count_difference");
  });

  it("says who wrote each line down", () => {
    expect(report.lines.map((line) => line.by)).toEqual(["owner", "staff", "owner", "owner"]);
  });

  it("adds up by reason, the biggest loss first, and lets a count that found more take the loss down", () => {
    expect(report.byReason.map((row) => [row.reason, row.lossCents])).toEqual([
      ["damaged", rs(200)],
      ["lost", rs(100)],
      ["count_difference", rs(60)],
    ]);
    expect(report.totalLossCents).toBe(rs(360));
  });
});

describe("Stock count report", () => {
  const count = movement({ id: 20, kind: "count", reason: "count_difference", qty: -3, looseQty: 0, valueCents: -rs(300), batchId: "batch-1" });
  const history = [
    { batchId: "batch-1", id: 5, qty: 50, loose: 0 },
    { batchId: "batch-1", id: 9, qty: -10, loose: 0 },
    { batchId: "batch-1", id: 20, qty: -3, loose: 0 },
    { batchId: "batch-2", id: 7, qty: 99, loose: 0 },
  ];

  it("tells what the system said before the count, what was counted and the difference", () => {
    const report = buildStockCountReport({
      date: "2026-11-14",
      counts: [{ movement: count, createdBy: OWNER, batch: { receivedOn: "2026-10-01" } }],
      history,
      corrected: new Set(),
      ownerId: OWNER,
      productNames: names,
      units,
    });
    const [line] = report.lines;
    expect(line).toMatchObject({ system: { qty: 40, loose: 0 }, counted: { qty: 37, loose: 0 }, difference: { qty: -3, loose: 0 }, valueCents: -rs(300), by: "owner", productName: "Urea" });
    expect(report.differenceCents).toBe(-rs(300));
    expect(report.period).toEqual({ start: "2026-11-14", end: "2026-11-14" });
  });

  it("leaves out a count that was corrected", () => {
    const report = buildStockCountReport({
      date: "2026-11-14",
      counts: [{ movement: count, createdBy: OWNER, batch: { receivedOn: "2026-10-01" } }],
      history,
      corrected: new Set([20]),
      ownerId: OWNER,
      productNames: names,
      units,
    });
    expect(report.lines).toEqual([]);
    expect(report.differenceCents).toBe(0);
  });

  it("ignores a line that is not a count", () => {
    const report = buildStockCountReport({
      date: "2026-11-14",
      counts: [{ movement: movement({ id: 21, kind: "adjust", reason: "lost" }), createdBy: null, batch: { receivedOn: "2026-10-01" } }],
      history,
      corrected: new Set(),
      ownerId: OWNER,
      productNames: names,
      units,
    });
    expect(report.lines).toEqual([]);
  });
});
