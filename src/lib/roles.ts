import type { Database } from "@/lib/supabase/types";

/**
 * Role rules in one place (Part F2 "lib/roles.ts", Part B2 permission matrix).
 *
 * Pages use it to build the menu and to send people away from screens their
 * role can't open; Server Actions use `can()` before writing. Row Level
 * Security in the database is always the final guard.
 */

/** Business roles inside one shop, exactly as the database enum. */
export type MemberRole = Database["public"]["Enums"]["member_role"];
export const MEMBER_ROLES = ["owner", "staff", "viewer"] as const satisfies readonly MemberRole[];

/** Website roles. */
export type PlatformRole = Database["public"]["Enums"]["platform_role"];

/** Every dashboard screen (paths without the language). */
export const dashboardRoutes = {
  home: "/dashboard",
  add: "/dashboard/add",
  entries: "/dashboard/entries",
  summary: "/dashboard/summary",
  products: "/dashboard/products",
  team: "/dashboard/team",
  /** The 8 reports: the list and, below it, each report (spec D10). Owner and Viewer; Staff get a 404. */
  reports: "/dashboard/reports",
  settings: "/dashboard/settings",
  /** Settings → Report details (owner name, address, tax year): Owner only. */
  reportDetails: "/dashboard/settings/reports",
  /** Settings → Categories (add, rename, hide, reorder, hidden cost): Owner only. */
  categories: "/dashboard/settings/categories",
  /** Stock: what is on the shelf (spec D11). Everybody sees quantities; only Owner and Viewer see costs. */
  stock: "/dashboard/stock",
  /** Stock in: a new load becomes a batch. Owner; Staff only when the owner allows it (Stock settings). */
  stockIn: "/dashboard/stock/in",
  /** The To buy list: low and finished products with the last price and supplier: Owner and Viewer (it shows costs). */
  stockToBuy: "/dashboard/stock/to-buy",
  /** Every change to stock with filters and a download: Owner and Viewer (it shows costs). */
  stockHistory: "/dashboard/stock/history",
  /** The stock guide: 8 short help pages and the first-time tour's link. Everybody who may open Stock. */
  stockHelp: "/dashboard/stock/help",
  /** Counting what is really on the shelf, batch by batch: Owner only. */
  stockCount: "/dashboard/stock/count",
  /** The people the shop buys from and what they are owed: Owner and Viewer. */
  suppliers: "/dashboard/suppliers",
  /** Settings → Stock: which stock features this shop uses: Owner only. */
  stockSettings: "/dashboard/settings/stock",
  /** The free calculators, inside the dashboard so a signed-in person never leaves it. Everybody. */
  calculators: "/dashboard/calculators",
  /** Send feedback, inside the dashboard. Everybody. */
  feedback: "/dashboard/feedback",
} as const;

export type DashboardRoute = (typeof dashboardRoutes)[keyof typeof dashboardRoutes];

/** Label keys of the menu items ("appNav" in messages/*.json). */
export type NavKey = "home" | "summary" | "reports" | "products" | "stock" | "calculators" | "settings" | "today" | "myEntries" | "entries";

export interface NavItem {
  href: DashboardRoute;
  key: NavKey;
}

/**
 * The menu of each role (Part C1 "Navigation by role"), the same on every screen
 * size. There is no "Add" item: Home has the + Income and − Expense buttons.
 */
export const NAV: Record<MemberRole, readonly NavItem[]> = {
  owner: [
    { href: dashboardRoutes.home, key: "home" },
    { href: dashboardRoutes.summary, key: "summary" },
    { href: dashboardRoutes.reports, key: "reports" },
    { href: dashboardRoutes.products, key: "products" },
    { href: dashboardRoutes.stock, key: "stock" },
    { href: dashboardRoutes.calculators, key: "calculators" },
    { href: dashboardRoutes.settings, key: "settings" },
  ],
  staff: [
    { href: dashboardRoutes.home, key: "today" },
    { href: dashboardRoutes.stock, key: "stock" },
    { href: dashboardRoutes.entries, key: "myEntries" },
    { href: dashboardRoutes.calculators, key: "calculators" },
  ],
  viewer: [
    { href: dashboardRoutes.summary, key: "summary" },
    { href: dashboardRoutes.entries, key: "entries" },
    { href: dashboardRoutes.reports, key: "reports" },
    { href: dashboardRoutes.stock, key: "stock" },
    { href: dashboardRoutes.calculators, key: "calculators" },
  ],
};

/** Places in the phone's bottom bar: with more, the Sinhala and Tamil labels no longer fit. */
export const PHONE_TAB_SLOTS = 4;

/**
 * The phone's bottom bar: the whole menu when it fits, otherwise the first items
 * and a last button (`more`) that opens the whole menu.
 */
export function phoneBar(items: readonly NavItem[]): { tabs: readonly NavItem[]; more: boolean } {
  if (items.length <= PHONE_TAB_SLOTS) return { tabs: items, more: false };
  return { tabs: items.slice(0, PHONE_TAB_SLOTS - 1), more: true };
}

/**
 * The menu for a role. The Stock item is there only when the shop uses stock
 * (the switch is On and the shop's own setting says so): a shop that does not
 * count stock never sees it.
 */
export function navItems(role: MemberRole, options: { stock: boolean }): readonly NavItem[] {
  return NAV[role].filter((item) => item.key !== "stock" || options.stock);
}

/** Screens each role may open (Part F2 "Routes and access"). */
const ALLOWED: Record<MemberRole, readonly DashboardRoute[]> = {
  owner: Object.values(dashboardRoutes),
  staff: [dashboardRoutes.home, dashboardRoutes.add, dashboardRoutes.entries, dashboardRoutes.stock, dashboardRoutes.stockIn, dashboardRoutes.stockHelp, dashboardRoutes.calculators, dashboardRoutes.feedback],
  viewer: [
    dashboardRoutes.summary,
    dashboardRoutes.entries,
    dashboardRoutes.reports,
    dashboardRoutes.stock,
    dashboardRoutes.stockToBuy,
    dashboardRoutes.stockHistory,
    dashboardRoutes.stockHelp,
    dashboardRoutes.suppliers,
    dashboardRoutes.calculators,
    dashboardRoutes.feedback,
  ],
};

/** True if this role may open this dashboard screen. Exact paths only. */
export function canOpen(role: MemberRole, path: string): boolean {
  return (ALLOWED[role] as readonly string[]).includes(path);
}

/** Where a role lands after login (Part C1): Viewers start on the summary. */
export function landing(role: MemberRole): DashboardRoute {
  return role === "viewer" ? dashboardRoutes.summary : dashboardRoutes.home;
}

/**
 * What each role may do with a shop's data (Part B2). Only the actions the
 * app checks in code are listed; RLS enforces the same rules in the database.
 */
const PERMISSIONS = {
  /** Add income / expense. */
  addEntry: ["owner", "staff"],
  /** Change an entry (Staff: their own, from today; RLS enforces which). */
  editEntry: ["owner", "staff"],
  /** Delete an entry (Part B2: Owner only). */
  deleteEntry: ["owner"],
  /** Today's profit, monthly summary, real profit. Staff never see totals (Part B3). */
  seeTotals: ["owner", "viewer"],
  /** "Move N records to your account?" after the first login. */
  importGuestEntries: ["owner"],
  /** Download every record as a CSV file (Settings). */
  exportData: ["owner"],
  /** Change the shop name, currency and language (Settings). */
  editShop: ["owner"],
  /** Add, rename, hide, reorder categories and mark hidden costs (Settings → Categories). */
  manageCategories: ["owner"],
  /** Open and download the reports (spec D10). Staff never see totals, so they get no reports. */
  seeReports: ["owner", "viewer"],
  /** Settings → Report details: what is printed on the reports. */
  editReportDetails: ["owner"],
  /** Add, change and put away products (Part D8). Staff and Viewers only read them. */
  manageProducts: ["owner"],
  /** Sell from stock, open a pack, and undo one's own sale (spec D11). Staff never see costs. */
  sellStock: ["owner", "staff"],
  /** Stock in: Owner, and Staff when Stock settings allow it (the database checks that setting). */
  addStock: ["owner", "staff"],
  /** Adjust, count, correct, suppliers and their payments, Stock settings: Owner only. */
  manageStock: ["owner"],
} as const satisfies Record<string, readonly MemberRole[]>;

export type Permission = keyof typeof PERMISSIONS;

export function can(role: MemberRole, permission: Permission): boolean {
  return (PERMISSIONS[permission] as readonly MemberRole[]).includes(role);
}
