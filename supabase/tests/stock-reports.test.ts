import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { TestDatabase } from "./helpers/test-database";

/**
 * What the 8 stock reports need from the database (spec D11, migration 0019): a report that is
 * printed, downloaded or shared is written down with its kind, and the table accepts the 16
 * kinds of the document and nothing else. The numbers come from functions tested in stock.test.ts.
 */

let db: TestDatabase;
const ids = { owner: "", viewer: "", staff: "", shop: "" };

const STOCK_KINDS = ["stock_on_hand", "stock_movement", "stock_purchases", "stock_batch_profit", "stock_slow", "stock_expiry", "stock_losses", "stock_count"];
const MONEY_KINDS = ["daily", "monthly", "expenses", "real_profit", "pnl", "bank", "products", "year_end"];

const write = (user: string, kind: string) =>
  db.as(user, (s) =>
    s.query("insert into report_exports (business_id, kind, period_start, period_end, format, language) values ($1, $2, '2026-12-01', '2026-12-31', 'pdf', 'en') returning id", [ids.shop, kind]),
  );

beforeAll(async () => {
  db = await TestDatabase.create();
  ids.owner = await db.createUser("Owner");
  ids.viewer = await db.createUser("Accountant");
  ids.staff = await db.createUser("Staff");
  ids.shop = await db.as(ids.owner, async (s) => (await s.query<{ id: string }>("insert into businesses (owner_id, name) values ($1, 'Shop') returning id", [ids.owner])).rows[0].id);
  await db.asService("insert into business_members (business_id, user_id, role) values ($1, $2, 'viewer'), ($1, $3, 'staff')", [ids.shop, ids.viewer, ids.staff]);
}, 60_000);

afterAll(async () => {
  await db?.close();
});

describe("report_exports: the kinds of report that can be written down", () => {
  it.each(STOCK_KINDS)("accepts the stock report %s", async (kind) => {
    await expect(write(ids.owner, kind)).resolves.toBeDefined();
  });

  it.each(MONEY_KINDS)("still accepts the money report %s", async (kind) => {
    await expect(write(ids.owner, kind)).resolves.toBeDefined();
  });

  it("refuses a kind that is not in the document", async () => {
    await expect(write(ids.owner, "stock_everything")).rejects.toThrow();
    await expect(write(ids.owner, "stock")).rejects.toThrow();
  });

  it("lets the Viewer write down a stock report, and not Staff", async () => {
    await expect(write(ids.viewer, "stock_on_hand")).resolves.toBeDefined();
    await expect(write(ids.staff, "stock_on_hand")).rejects.toThrow();
  });

  it("lists the reports to the Owner and the Viewer only", async () => {
    const count = (user: string) => db.as(user, async (s) => (await s.query<{ n: number }>("select count(*)::int as n from report_exports")).rows[0].n);
    expect(await count(ids.owner)).toBeGreaterThan(0);
    expect(await count(ids.viewer)).toBeGreaterThan(0);
    expect(await count(ids.staff)).toBe(0);
  });
});
