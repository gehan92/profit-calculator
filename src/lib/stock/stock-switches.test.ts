import { describe, expect, it } from "vitest";
import type { FeatureFlag } from "@/lib/features/flag";
import { resolveStockAccess, type StockAccessInput } from "./stock-switches";

const flag = (key: string, overrides: Partial<FeatureFlag> = {}): FeatureFlag => ({
  key, name: key, description: null, category: "stock", status: "on", minPlan: "pro", lockedFree: false, alwaysOn: false,
  roles: null, locales: null, countries: null, rolloutPercent: 100, whatsNew: null, updatedAt: "2026-12-06T00:00:00Z", ...overrides,
});

const input = (overrides: Partial<StockAccessInput> = {}): StockAccessInput => ({
  enabledKeys: [],
  flags: [flag("stock"), flag("stock_reports")],
  context: { role: "owner", locale: "en" },
  shopTier: "pro",
  businessType: "agro",
  choices: {},
  ...overrides,
});

describe("resolveStockAccess", () => {
  it("opens stock for a Pro shop of a type that counts stock", () => {
    const access = resolveStockAccess(input(), "owner");
    expect(access).toMatchObject({ state: "on", reports: "on", canAddStock: true });
    expect(access.settings).toMatchObject({ stock: true, batches: true, open_packs: true, expiry: true });
  });

  it("locks stock for a shop on Free, and shows that only to the owner", () => {
    expect(resolveStockAccess(input({ shopTier: "free" }), "owner")).toMatchObject({ state: "locked", reports: "locked", canAddStock: false });
    expect(resolveStockAccess(input({ shopTier: "free", context: { role: "staff", locale: "en" } }), "staff").state).toBe("off");
    expect(resolveStockAccess(input({ shopTier: "free", context: { role: "viewer", locale: "en" } }), "viewer").state).toBe("off");
  });

  it("says nothing can be saved when a Free switch lets a Free shop in (the database asks for Pro)", () => {
    const flags = [flag("stock", { minPlan: "free" }), flag("stock_reports")];
    const free = input({ shopTier: "free", flags, enabledKeys: ["stock"] });
    expect(resolveStockAccess(free, "owner")).toMatchObject({ state: "on", needsPro: true });
    expect(resolveStockAccess(input({ flags, enabledKeys: ["stock"] }), "owner")).toMatchObject({ state: "on", needsPro: false });
    expect(resolveStockAccess(input({ shopTier: "free" }), "owner").needsPro).toBe(false);
  });

  it("follows the SHOP's plan: an accountant on Free can open the stock of a Pro shop", () => {
    expect(resolveStockAccess(input({ context: { role: "viewer", locale: "en" } }), "viewer").state).toBe("on");
  });

  it("is off when the admin switched it off", () => {
    expect(resolveStockAccess(input({ flags: [flag("stock", { status: "off" }), flag("stock_reports")] }), "owner").state).toBe("off");
  });

  it("is off for a business type that does not count stock, until the owner switches it on", () => {
    expect(resolveStockAccess(input({ businessType: "salon" }), "owner")).toMatchObject({ state: "off", reports: "off" });
    expect(resolveStockAccess(input({ businessType: "salon", choices: { stock: true } }), "owner").state).toBe("on");
  });

  it("keeps the stock reports apart from the stock screens", () => {
    const access = resolveStockAccess(input({ flags: [flag("stock"), flag("stock_reports", { status: "off" })] }), "owner");
    expect(access).toMatchObject({ state: "on", reports: "off" });
  });

  it("lets Staff add stock in only when the owner allows it", () => {
    const staff = { role: "staff", locale: "en" } as const;
    expect(resolveStockAccess(input({ context: staff }), "staff").canAddStock).toBe(false);
    expect(resolveStockAccess(input({ context: staff, choices: { staff_stock_in: true } }), "staff").canAddStock).toBe(true);
  });

  it("never lets a Viewer add stock in", () => {
    expect(resolveStockAccess(input({ context: { role: "viewer", locale: "en" }, choices: { staff_stock_in: true } }), "viewer").canAddStock).toBe(false);
  });
});
