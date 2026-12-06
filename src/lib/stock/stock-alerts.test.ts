import { describe, expect, it } from "vitest";
import type { StockLevel, SupplierBalance } from "./stock";
import { hasStockAlerts, isSlowCheckDay, stockAlerts, type ExpiringBatch } from "./stock-alerts";

/** A Friday. */
const TODAY = "2026-12-04";

const level = (name: string, low: boolean): StockLevel => ({
  productId: name,
  name,
  unit: "bag",
  looseUnit: null,
  packSize: null,
  qty: low ? 1 : 50,
  loose: 0,
  priceCents: 100,
  loosePriceCents: null,
  low,
  nextExpiry: null,
});

const batch = (status: ExpiringBatch["status"]): ExpiringBatch => ({
  batchId: status,
  product: "Urea",
  expiryDate: "2026-12-20",
  qty: 5,
  loose: 0,
  valueCents: 100,
  status,
});

const supplier = (owedCents: number, nextDue: string | null): SupplierBalance => ({
  supplierId: String(owedCents),
  name: "S",
  phone: null,
  boughtCents: owedCents,
  paidCents: 0,
  owedCents,
  nextDue,
});

describe("stockAlerts", () => {
  it("counts low products, batches that expire soon, expired batches, and what is owed", () => {
    const alerts = stockAlerts(
      [level("a", true), level("b", false), level("c", true)],
      [batch("soon"), batch("soon"), batch("expired")],
      [supplier(30_200_000, "2026-12-31"), supplier(500_000, "2026-12-12"), supplier(0, "2026-12-01")],
      TODAY,
    );
    expect(alerts).toMatchObject({ lowCount: 2, expiringCount: 2, expiredCount: 1, owedCents: 30_700_000, nextDue: "2026-12-12" });
  });

  it("ignores the due date of a supplier that is paid up", () => {
    expect(stockAlerts([], [], [supplier(0, "2026-12-01"), supplier(100, null)], TODAY).nextDue).toBeNull();
  });

  it("says there is nothing to tell when all is well", () => {
    expect(hasStockAlerts(stockAlerts([level("a", false)], [], [], TODAY))).toBe(false);
  });

  it("says there is something when any one thing needs attention", () => {
    expect(hasStockAlerts(stockAlerts([level("a", true)], [], [], TODAY))).toBe(true);
    expect(hasStockAlerts(stockAlerts([], [batch("expired")], [], TODAY))).toBe(true);
    expect(hasStockAlerts(stockAlerts([], [], [supplier(1, null)], TODAY))).toBe(true);
  });
});

describe("a payment that is due", () => {
  const due = (date: string) => stockAlerts([], [], [supplier(100, date)], TODAY).dueInDays;

  it("counts the days from today to the earliest due date", () => {
    expect(due("2026-12-11")).toBe(7);
    expect(due("2026-12-05")).toBe(1);
    expect(due("2026-12-04")).toBe(0);
  });

  it("is negative once the date has passed", () => {
    expect(due("2026-12-01")).toBe(-3);
  });

  it("is nothing when no owed supplier has a due date", () => {
    expect(stockAlerts([], [], [supplier(100, null)], TODAY).dueInDays).toBeNull();
    expect(stockAlerts([], [], [supplier(0, "2026-12-05")], TODAY).dueInDays).toBeNull();
  });

  it("goes by the earliest date, across month ends", () => {
    expect(stockAlerts([], [], [supplier(100, "2027-01-02"), supplier(200, "2026-12-31")], TODAY).dueInDays).toBe(27);
  });
});

describe("slow-moving stock", () => {
  it("adds up the products and what they are worth", () => {
    const alerts = stockAlerts([], [], [], TODAY, [{ valueCents: 300_000 }, { valueCents: 50_000 }]);
    expect(alerts).toMatchObject({ slowCount: 2, slowCents: 350_000 });
  });

  it("is zero when none was looked up (not the check day)", () => {
    expect(stockAlerts([], [], [], TODAY)).toMatchObject({ slowCount: 0, slowCents: 0 });
  });

  it("is something to tell the owner", () => {
    expect(hasStockAlerts(stockAlerts([], [], [], TODAY, [{ valueCents: 1 }]))).toBe(true);
  });

  it("is looked at once a week, on Monday", () => {
    expect(isSlowCheckDay("2026-12-07")).toBe(true);
    const others = ["2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13", "2026-12-14"];
    expect(others.filter(isSlowCheckDay)).toEqual(["2026-12-14"]);
  });
});
