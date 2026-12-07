import { describe, expect, it } from "vitest";
import { can, canOpen, dashboardRoutes, landing, MEMBER_ROLES, NAV, navItems, PHONE_TAB_SLOTS, phoneBar } from "./roles";

/** Part F2 "Routes and access" table, one row per screen: [path, owner, staff, viewer]. */
const ROUTE_TABLE: [string, boolean, boolean, boolean][] = [
  ["/dashboard", true, true, false],
  ["/dashboard/add", true, true, false],
  ["/dashboard/entries", true, true, true],
  ["/dashboard/summary", true, false, true],
  ["/dashboard/products", true, false, false],
  ["/dashboard/reports", true, false, true],
  ["/dashboard/settings", true, false, false],
  ["/dashboard/settings/categories", true, false, false],
  ["/dashboard/settings/reports", true, false, false],
  ["/dashboard/team", true, false, false],
  ["/dashboard/stock", true, true, true],
  ["/dashboard/stock/in", true, true, false],
  ["/dashboard/stock/to-buy", true, false, true],
  ["/dashboard/stock/history", true, false, true],
  ["/dashboard/stock/count", true, false, false],
  ["/dashboard/stock/help", true, true, true],
  ["/dashboard/suppliers", true, false, true],
  ["/dashboard/settings/stock", true, false, false],
  ["/dashboard/calculators", true, true, true],
  ["/dashboard/feedback", true, true, true],
];

describe("canOpen (Part F2 routes table)", () => {
  it.each(ROUTE_TABLE)("%s → owner %s, staff %s, viewer %s", (path, owner, staff, viewer) => {
    expect(canOpen("owner", path)).toBe(owner);
    expect(canOpen("staff", path)).toBe(staff);
    expect(canOpen("viewer", path)).toBe(viewer);
  });

  it("refuses unknown paths and look-alikes", () => {
    expect(canOpen("owner", "/dashboard/addx")).toBe(false);
    expect(canOpen("staff", "/dashboard/summary/2026-11")).toBe(false);
    expect(canOpen("owner", "/admin")).toBe(false);
  });
});

describe("landing", () => {
  it("sends Owner and Staff home and Viewers to the summary", () => {
    expect(landing("owner")).toBe("/dashboard");
    expect(landing("staff")).toBe("/dashboard");
    expect(landing("viewer")).toBe("/dashboard/summary");
  });

  it("is always a screen the role may open", () => {
    for (const role of MEMBER_ROLES) expect(canOpen(role, landing(role))).toBe(true);
  });
});

describe("NAV (Part C1 navigation by role)", () => {
  it("gives the Owner Home · Summary · Reports · Products · Stock · Calculators · Settings", () => {
    expect(NAV.owner.map((item) => item.key)).toEqual(["home", "summary", "reports", "products", "stock", "calculators", "settings"]);
  });

  it("shows the Stock item only to a shop that uses stock", () => {
    for (const role of MEMBER_ROLES) {
      expect(navItems(role, { stock: true }).map((item) => item.key)).toContain("stock");
      expect(navItems(role, { stock: false }).map((item) => item.key)).not.toContain("stock");
    }
    expect(navItems("owner", { stock: false })).toHaveLength(NAV.owner.length - 1);
  });

  it("gives Staff a Stock tab (quantities only) and the Viewer one too", () => {
    expect(NAV.staff.map((item) => item.key)).toEqual(["today", "stock", "myEntries", "calculators"]);
    expect(NAV.viewer.map((item) => item.key)).toEqual(["summary", "entries", "reports", "stock", "calculators"]);
  });

  it("gives the Viewer Summary · Entries · Reports and the Staff no Reports", () => {
    expect(NAV.viewer.map((item) => item.key)).toContain("reports");
    expect(NAV.staff.map((item) => item.key)).not.toContain("reports");
    expect(NAV.owner.map((item) => item.key)).toContain("reports");
  });

  it("has no Add item in any menu: Home has the + Income and − Expense buttons", () => {
    for (const role of MEMBER_ROLES) expect(NAV[role].map((item) => item.href)).not.toContain(dashboardRoutes.add);
  });

  it("offers a phone the same screens: what fits in the bar, and the whole menu behind the last button", () => {
    const owner = phoneBar(navItems("owner", { stock: true }));
    expect(owner.tabs.map((item) => item.key)).toEqual(["home", "summary", "reports"]);
    expect(owner.more).toBe(true);

    const staff = phoneBar(navItems("staff", { stock: true }));
    expect(staff.tabs).toEqual(NAV.staff);
    expect(staff.more).toBe(false);

    for (const role of MEMBER_ROLES) {
      for (const stock of [true, false]) {
        const bar = phoneBar(navItems(role, { stock }));
        expect(bar.tabs.length + (bar.more ? 1 : 0)).toBeLessThanOrEqual(PHONE_TAB_SLOTS);
      }
    }
  });

  it("only links to screens the role may open", () => {
    for (const role of MEMBER_ROLES) {
      for (const item of NAV[role]) expect(canOpen(role, item.href)).toBe(true);
    }
  });

  it("knows every route", () => {
    expect(Object.values(dashboardRoutes)).toHaveLength(20);
  });
});

describe("can (Part B2 permission matrix)", () => {
  it("lets Owner and Staff add entries, not Viewers", () => {
    expect(can("owner", "addEntry")).toBe(true);
    expect(can("staff", "addEntry")).toBe(true);
    expect(can("viewer", "addEntry")).toBe(false);
  });

  it("lets Owner and Staff edit entries, but only the Owner delete them (Part B2)", () => {
    expect(MEMBER_ROLES.filter((role) => can(role, "editEntry"))).toEqual(["owner", "staff"]);
    expect(MEMBER_ROLES.filter((role) => can(role, "deleteEntry"))).toEqual(["owner"]);
  });

  it("never shows totals to Staff", () => {
    expect(can("owner", "seeTotals")).toBe(true);
    expect(can("viewer", "seeTotals")).toBe(true);
    expect(can("staff", "seeTotals")).toBe(false);
  });

  it("lets only the Owner move guest records in", () => {
    expect(MEMBER_ROLES.filter((role) => can(role, "importGuestEntries"))).toEqual(["owner"]);
    // Settings: only the Owner changes the shop or downloads all records.
    expect(MEMBER_ROLES.filter((role) => can(role, "exportData"))).toEqual(["owner"]);
    expect(MEMBER_ROLES.filter((role) => can(role, "editShop"))).toEqual(["owner"]);
  });

  it("lets the Owner and the Viewer open the reports, never the Staff; only the Owner changes what is printed", () => {
    expect(MEMBER_ROLES.filter((role) => can(role, "seeReports"))).toEqual(["owner", "viewer"]);
    expect(MEMBER_ROLES.filter((role) => can(role, "editReportDetails"))).toEqual(["owner"]);
  });

  it("lets only the Owner change categories and products (Staff and Viewers only read them)", () => {
    expect(MEMBER_ROLES.filter((role) => can(role, "manageCategories"))).toEqual(["owner"]);
    expect(MEMBER_ROLES.filter((role) => can(role, "manageProducts"))).toEqual(["owner"]);
  });

  it("lets Owner and Staff sell from stock and add stock in; only the Owner adjusts, counts, pays suppliers and changes Stock settings", () => {
    expect(MEMBER_ROLES.filter((role) => can(role, "sellStock"))).toEqual(["owner", "staff"]);
    expect(MEMBER_ROLES.filter((role) => can(role, "addStock"))).toEqual(["owner", "staff"]);
    expect(MEMBER_ROLES.filter((role) => can(role, "manageStock"))).toEqual(["owner"]);
  });
});
