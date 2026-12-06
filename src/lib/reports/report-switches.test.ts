import { describe, expect, it } from "vitest";
import type { FeatureFlag } from "@/lib/features/flag";
import { planIncludes, resolveReportSwitches, type ShopTier } from "./report-switches";

const flag = (key: string, overrides: Partial<FeatureFlag> = {}): FeatureFlag => ({
  key,
  name: key,
  description: null,
  category: "reports",
  status: "on",
  minPlan: "free",
  lockedFree: false,
  alwaysOn: false,
  roles: null,
  locales: null,
  countries: null,
  rolloutPercent: 100,
  whatsNew: null,
  updatedAt: "2026-12-06T00:00:00Z",
  ...overrides,
});

/** The 10 report switches as the database has them (Pro ones need the Pro plan). */
const FLAGS = [
  flag("report_daily"),
  flag("report_monthly"),
  flag("report_expenses"),
  flag("report_real_profit"),
  flag("pdf_reports"),
  flag("report_pnl", { minPlan: "pro" }),
  flag("report_bank", { minPlan: "pro" }),
  flag("report_products", { minPlan: "pro" }),
  flag("report_year_end", { minPlan: "pro" }),
  flag("report_excel", { minPlan: "pro" }),
  flag("report_email", { minPlan: "pro" }),
];

/** What `my_features()` returns for a person on a plan: the free switches, plus the Pro ones for a Pro person. */
const keysFor = (tier: ShopTier, flags: readonly FeatureFlag[] = FLAGS) =>
  flags.filter((f) => f.status === "on" && (f.minPlan === "free" || tier === "pro" || tier === "business")).map((f) => f.key);

const switches = (shopTier: ShopTier, own: ShopTier = shopTier, flags: readonly FeatureFlag[] = FLAGS, role: "owner" | "viewer" | "staff" = "owner", locale = "en") =>
  resolveReportSwitches({ enabledKeys: keysFor(own, flags), flags, context: { role, locale }, shopTier });

describe("planIncludes", () => {
  it("Pro and Business include Pro; Free and unknown do not", () => {
    expect(planIncludes("pro", "pro")).toBe(true);
    expect(planIncludes("business", "pro")).toBe(true);
    expect(planIncludes("free", "pro")).toBe(false);
    expect(planIncludes(null, "pro")).toBe(false);
    expect(planIncludes(null, "free")).toBe(true);
  });
});

describe("resolveReportSwitches", () => {
  it("everything Off: nothing is open, nothing is locked", () => {
    const off = FLAGS.map((f) => ({ ...f, status: "off" as const }));
    expect(switches("pro", "pro", off)).toEqual({ shopTier: "pro", open: [], locked: [], pdf: false, excel: false, email: false });
  });

  it("a Free shop opens the 4 free reports and PDF; the 4 Pro reports are locked, not hidden", () => {
    const result = switches("free");
    expect(result.open).toEqual(["daily", "monthly", "expenses", "real_profit"]);
    expect(result.locked).toEqual(["pnl", "bank", "products", "year_end"]);
    expect(result.pdf).toBe(true);
    expect(result.excel).toBe(false);
    expect(result.email).toBe(false);
  });

  it("a Pro shop opens all 8 reports, Excel and email", () => {
    const result = switches("pro");
    expect(result.open).toHaveLength(8);
    expect(result.locked).toEqual([]);
    expect(result.excel).toBe(true);
    expect(result.email).toBe(true);
  });

  it("an accountant (Viewer) on the Free plan opens the Pro reports of a shop whose owner pays", () => {
    const result = switches("pro", "free", FLAGS, "viewer");
    expect(result.open).toContain("pnl");
    expect(result.open).toContain("bank");
    expect(result.locked).toEqual([]);
    expect(result.excel).toBe(true);
  });

  it("a Pro accountant gets nothing extra from a shop on the Free plan", () => {
    const result = switches("free", "pro", FLAGS, "viewer");
    expect(result.open).not.toContain("pnl");
    expect(result.locked).toContain("pnl");
    expect(result.excel).toBe(false);
  });

  it("a Pro report switched to Beta or Off is hidden even from a Pro shop's locked view; Beta needs the person to be a tester", () => {
    const flags = FLAGS.map((f) => (f.key === "report_pnl" ? { ...f, status: "beta" as const } : f));
    const free = switches("free", "free", flags);
    expect(free.open).not.toContain("pnl");
    expect(free.locked).not.toContain("pnl");
    // the database lists the person as a tester (a feature override), so it is open for them
    const tester = resolveReportSwitches({ enabledKeys: [...keysFor("free", flags), "report_pnl"], flags, context: { role: "owner", locale: "en" }, shopTier: "free" });
    expect(tester.open).toContain("pnl");
  });

  it("a Pro report in a slow roll-out follows the database's choice for the person", () => {
    const flags = FLAGS.map((f) => (f.key === "report_bank" ? { ...f, rolloutPercent: 30 } : f));
    // the database picked this person (keysFor lists it): open
    expect(switches("pro", "pro", flags).open).toContain("bank");
    const notPicked = resolveReportSwitches({ enabledKeys: keysFor("pro", flags).filter((key) => key !== "report_bank"), flags, context: { role: "owner", locale: "en" }, shopTier: "pro" });
    expect(notPicked.open).not.toContain("bank");
    expect(notPicked.locked).not.toContain("bank");
  });

  it("limits by role and language still apply (a report limited to Owners is not for a Viewer)", () => {
    const flags = FLAGS.map((f) => (f.key === "report_monthly" ? { ...f, roles: ["owner" as const] } : f));
    expect(switches("free", "free", flags, "viewer").open).not.toContain("monthly");
    expect(switches("free", "free", flags, "owner").open).toContain("monthly");

    const english = FLAGS.map((f) => (f.key === "report_pnl" ? { ...f, locales: ["en"] } : f));
    expect(switches("pro", "pro", english, "owner", "si").open).not.toContain("pnl");
    expect(switches("pro", "pro", english, "owner", "si").locked).not.toContain("pnl");
    expect(switches("pro", "pro", english, "owner", "en").open).toContain("pnl");
  });

  it("an unknown shop plan counts as Free", () => {
    expect(switches(null, "free").locked).toContain("pnl");
  });
});

describe("the stock reports", () => {
  const STOCK = ["stock_on_hand", "stock_movement", "stock_purchases", "stock_batch_profit", "stock_slow", "stock_expiry", "stock_losses", "stock_count"];

  it("are off unless the shop's stock access says otherwise, whatever the other switches say", () => {
    expect(switches("pro").open).not.toContain("stock_on_hand");
    expect(switches("pro").locked).not.toContain("stock_on_hand");
  });

  it("follow the stock access of the person in the shop: open, locked or off", () => {
    const input = (stockReports: "on" | "locked" | "off") =>
      resolveReportSwitches({ enabledKeys: keysFor("pro"), flags: FLAGS, context: { role: "owner", locale: "en" }, shopTier: "pro", stockReports });
    expect(input("on").open).toEqual(expect.arrayContaining(STOCK));
    expect(input("on").locked).toEqual([]);
    expect(input("locked").locked).toEqual(STOCK);
    expect(input("locked").open).not.toContain("stock_slow");
    expect(input("off").open).not.toContain("stock_slow");
    expect(input("off").locked).not.toContain("stock_slow");
  });

  it("do not change the money reports", () => {
    const input = resolveReportSwitches({ enabledKeys: keysFor("free"), flags: FLAGS, context: { role: "owner", locale: "en" }, shopTier: "free", stockReports: "on" });
    expect(input.open).toEqual(expect.arrayContaining(["daily", "monthly", "expenses", "real_profit"]));
    expect(input.locked).toEqual(expect.arrayContaining(["pnl", "bank", "products", "year_end"]));
  });
});

