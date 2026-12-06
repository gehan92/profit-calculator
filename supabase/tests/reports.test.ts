import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { EntryBook } from "@/lib/entries/entry-book";
import { TestDatabase, type Session } from "./helpers/test-database";

/**
 * Reports (Part D10), migration 0015: the report functions give the sample month
 * of the spec exactly (income 650,000, gross profit 200,000, cash profit 110,000,
 * real profit 72,000), months with no records show 0, Staff and strangers get
 * nothing, Viewers can read and log reports, only the Owner can switch a bank
 * code off, the public check shows no numbers once it is off, and the admin
 * sees counts only. All money below is in cents (Rs 1 = 100).
 */

let db: TestDatabase;
const ids = { admin: "", owner: "", staff: "", viewer: "", other: "", shop: "", otherShop: "" };

const rs = (rupees: number) => rupees * 100;

/** The sample month of the spec: November 2026. */
const SAMPLE: { type: "income" | "expense"; category: string; rupees: number; date: string }[] = [
  { type: "income", category: "sales", rupees: 400_000, date: "2026-11-03" },
  { type: "income", category: "sales", rupees: 240_000, date: "2026-11-20" },
  { type: "income", category: "other_income", rupees: 10_000, date: "2026-11-28" },
  { type: "expense", category: "stock", rupees: 450_000, date: "2026-11-02" },
  { type: "expense", category: "rent", rupees: 50_000, date: "2026-11-01" },
  { type: "expense", category: "electricity", rupees: 40_000, date: "2026-11-10" },
  { type: "expense", category: "transport", rupees: 8_000, date: "2026-11-12" },
  { type: "expense", category: "family_use", rupees: 20_000, date: "2026-11-15" },
  { type: "expense", category: "wastage", rupees: 10_000, date: "2026-11-25" },
];

async function count(s: Session, sql: string, params: unknown[] = []): Promise<number> {
  const { rows } = await s.query<{ n: number }>(`select count(*)::int as n from (${sql}) q`, params);
  return rows[0].n;
}

const addEntries = async (shop: string, entries: typeof SAMPLE) => {
  for (const entry of entries) {
    await db.asService(
      `insert into entries (business_id, type, category, amount_cents, entry_date, created_by)
       values ($1, $2, $3, $4, $5, $6)`,
      [shop, entry.type, entry.category, rs(entry.rupees), entry.date, ids.owner],
    );
  }
};

interface Summary {
  sales: string; other_income: string; income: string; cost_of_sales: string; operating: string; owner_costs: string;
  hidden_costs: string; gross_profit: string; cash_profit: string; real_profit: string; entries: number; days_recorded: number;
}
const summaryAs = async (user: string, shop: string, d1: string, d2: string) =>
  db.as(user, async (s) => (await s.query<Summary>("select * from report_summary($1, $2, $3)", [shop, d1, d2])).rows);

beforeAll(async () => {
  db = await TestDatabase.create();
  ids.admin = await db.createUser("Admin");
  ids.owner = await db.createUser("Owner");
  ids.staff = await db.createUser("Staff");
  ids.viewer = await db.createUser("Viewer");
  ids.other = await db.createUser("Other Owner");
  await db.asService("update profiles set platform_role = 'admin' where id = $1", [ids.admin]);

  const shop = (owner: string, name: string) =>
    db.as(owner, async (s) => (await s.query<{ id: string }>("insert into businesses (owner_id, name) values ($1, $2) returning id", [owner, name])).rows[0].id);
  ids.shop = await shop(ids.owner, "Kamala Stores");
  ids.otherShop = await shop(ids.other, "Other Shop");
  await db.asService("insert into business_members (business_id, user_id, role) values ($1, $2, 'staff'), ($1, $3, 'viewer')", [ids.shop, ids.staff, ids.viewer]);

  await addEntries(ids.shop, SAMPLE);
  // a different shop with different numbers: it must never leak into Kamala Stores
  await db.asService(
    `insert into entries (business_id, type, category, amount_cents, entry_date, created_by)
     values ($1, 'income', 'sales', 99999900, '2026-11-05', $2)`,
    [ids.otherShop, ids.other],
  );
}, 60_000);

afterAll(async () => {
  await db?.close();
});

describe("report_summary: the sample month of the spec", () => {
  it("gives income 650,000, cost of sales 450,000, operating 108,000, drawings 20,000, hidden costs 38,000", async () => {
    const [row] = await summaryAs(ids.owner, ids.shop, "2026-11-01", "2026-11-30");
    expect(Number(row.sales)).toBe(rs(640_000));
    expect(Number(row.other_income)).toBe(rs(10_000));
    expect(Number(row.income)).toBe(rs(650_000));
    expect(Number(row.cost_of_sales)).toBe(rs(450_000));
    expect(Number(row.operating)).toBe(rs(108_000));
    expect(Number(row.owner_costs)).toBe(rs(20_000));
    expect(Number(row.hidden_costs)).toBe(rs(38_000));
  });

  it("gives gross profit 200,000, cash profit 110,000 and real profit 72,000", async () => {
    const [row] = await summaryAs(ids.owner, ids.shop, "2026-11-01", "2026-11-30");
    expect(Number(row.gross_profit)).toBe(rs(200_000));
    expect(Number(row.cash_profit)).toBe(rs(110_000));
    expect(Number(row.real_profit)).toBe(rs(72_000));
    expect(row.entries).toBe(9);
  });

  it("counts the days that have records", async () => {
    const [row] = await summaryAs(ids.owner, ids.shop, "2026-11-01", "2026-11-30");
    expect(row.days_recorded).toBe(9);
  });

  it("a period with no records gives zeros (and not an empty answer)", async () => {
    const [row] = await summaryAs(ids.owner, ids.shop, "2026-10-01", "2026-10-31");
    expect(Number(row.income)).toBe(0);
    expect(Number(row.real_profit)).toBe(0);
    expect(row.entries).toBe(0);
    expect(row.days_recorded).toBe(0);
  });

  it("only counts the days asked for", async () => {
    const [row] = await summaryAs(ids.owner, ids.shop, "2026-11-01", "2026-11-02");
    expect(Number(row.income)).toBe(0);
    expect(Number(row.cost_of_sales)).toBe(rs(450_000));
    expect(Number(row.operating)).toBe(rs(50_000));
  });

  it("an entry must have one of the shop's own categories, so no entry can fall outside the totals", async () => {
    await expect(
      db.asService(
        `insert into entries (business_id, type, category, amount_cents, entry_date, created_by)
         values ($1, 'income', 'made_up_key', 100000, '2026-12-05', $2)`,
        [ids.shop, ids.owner],
      ),
    ).rejects.toThrow();
    const [row] = await summaryAs(ids.owner, ids.shop, "2026-12-01", "2026-12-31");
    expect(row.entries).toBe(0);
  });
});

describe("report_summary and the summary page's own maths", () => {
  it("add up 120 mixed entries to exactly the same income, cash profit, hidden costs and real profit as the EntryBook the Summary and Home screens use", async () => {
    const shop = (
      await db.asService<{ id: string }>("insert into businesses (owner_id, name) values ($1, 'Parity Shop') returning id", [ids.other])
    ).rows[0].id;
    const cats = (
      await db.asService<{ id: string; type: string; counts_as: string }>("select id, type, counts_as from categories where business_id = $1 and type <> 'product'", [shop])
    ).rows;
    const hidden = new Set(cats.filter((c) => c.counts_as === "hidden_cost").map((c) => c.id));
    let seed = 20261206;
    const next = (n: number) => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed % n;
    };
    const booked: { type: "income" | "expense"; category: string; amountCents: number }[] = [];
    for (let i = 0; i < 120; i++) {
      const type = next(3) === 0 ? "income" : "expense";
      const options = cats.filter((c) => c.type === type);
      const category = options[next(options.length)].id;
      const amountCents = 100 * (1 + next(90_000));
      const day = String(1 + next(30)).padStart(2, "0");
      await db.asService(
        `insert into entries (business_id, type, category, category_id, amount_cents, entry_date, created_by)
         values ($1, $2, null, $3, $4, $5, $6)`,
        [shop, type, category, amountCents, `2026-11-${day}`, ids.other],
      );
      booked.push({ type, category, amountCents });
    }

    const totals = EntryBook.total(booked, { isHiddenCost: (category, type) => type === "expense" && hidden.has(category) });
    const [row] = await summaryAs(ids.other, shop, "2026-11-01", "2026-11-30");
    expect(Number(row.income)).toBe(totals.incomeCents);
    expect(Number(row.cash_profit)).toBe(totals.profitCents);
    expect(Number(row.hidden_costs)).toBe(totals.hiddenCostCents);
    expect(Number(row.real_profit)).toBe(totals.realProfitCents);
    expect(row.entries).toBe(totals.count);
    // and the P&L parts always add up to the whole: nothing is lost
    expect(Number(row.cost_of_sales) + Number(row.operating) + Number(row.owner_costs)).toBe(totals.expenseCents + totals.hiddenCostCents);
    await db.asService("delete from businesses where id = $1", [shop]);
  });
});

describe("report_by_category", () => {
  it("gives each money-out category with its share (spec sample: stock 77.9%, rent 8.7%, electricity 6.9%, family use 3.5%, wastage 1.7%, transport 1.4%)", async () => {
    const rows = await db.as(ids.owner, async (s) =>
      (await s.query<{ type: string; key: string; total: string; share: string; counts_as: string }>(
        "select type, key, total, share, counts_as from report_by_category($1, '2026-11-01', '2026-11-30') where type = 'expense'",
        [ids.shop],
      )).rows,
    );
    expect(rows.map((r) => [r.key, Number(r.total) / 100, Number(r.share)])).toEqual([
      ["stock", 450_000, 77.9],
      ["rent", 50_000, 8.7],
      ["electricity", 40_000, 6.9],
      ["family_use", 20_000, 3.5],
      ["wastage", 10_000, 1.7],
      ["transport", 8_000, 1.4],
    ]);
    expect(rows.filter((r) => r.counts_as === "hidden_cost").map((r) => r.key).toSorted()).toEqual(["family_use", "transport", "wastage"]);
  });

  it("splits money in the same way (sales 98.5%, other income 1.5%)", async () => {
    const rows = await db.as(ids.owner, async (s) =>
      (await s.query<{ key: string; share: string }>("select key, share from report_by_category($1, '2026-11-01', '2026-11-30') where type = 'income'", [ids.shop])).rows,
    );
    expect(rows.map((r) => [r.key, Number(r.share)])).toEqual([["sales", 98.5], ["other_income", 1.5]]);
  });
});

describe("report_by_period", () => {
  it("shows every day of the month, empty days as 0, and the profit of each day", async () => {
    const rows = await db.as(ids.owner, async (s) =>
      (await s.query<{ period: string; income: string; expenses: string; profit: string; hidden_costs: string; days_recorded: number }>(
        "select period::text, income, expenses, profit, hidden_costs, days_recorded from report_by_period($1, '2026-11-01', '2026-11-30', 'day')",
        [ids.shop],
      )).rows,
    );
    expect(rows).toHaveLength(30);
    const day = (d: string) => rows.find((r) => r.period === d)!;
    expect(Number(day("2026-11-03").income)).toBe(rs(400_000));
    expect(Number(day("2026-11-02").profit)).toBe(rs(-450_000));
    expect(day("2026-11-04")).toMatchObject({ income: 0, expenses: 0, profit: 0, hidden_costs: 0, days_recorded: 0 });
    // family use (hidden) was paid on the 15th: the day's real profit is -20,000, its cash profit 0
    expect(day("2026-11-15")).toMatchObject({ profit: rs(-20_000), hidden_costs: rs(20_000) });
    // the hidden costs of the days add up to the month's 38,000
    expect(rows.reduce((sum, r) => sum + Number(r.hidden_costs), 0)).toBe(rs(38_000));
  });

  it("groups by month, and a month with no records shows 0", async () => {
    const rows = await db.as(ids.owner, async (s) =>
      (await s.query<{ period: string; income: string; profit: string; days_recorded: number }>(
        "select period::text, income, profit, days_recorded from report_by_period($1, '2026-09-01', '2026-11-30', 'month')",
        [ids.shop],
      )).rows,
    );
    expect(rows.map((r) => r.period)).toEqual(["2026-09-01", "2026-10-01", "2026-11-01"]);
    expect(rows[0]).toMatchObject({ income: 0, profit: 0, days_recorded: 0 });
    expect(Number(rows[2].income)).toBe(rs(650_000));
    expect(Number(rows[2].profit)).toBe(rs(650_000 - 578_000));
    expect(rows[2].days_recorded).toBe(9);
  });

  it("refuses a made-up step, a backwards period and a period that is too long", async () => {
    for (const sql of [
      "select * from report_by_period($1, '2026-11-01', '2026-11-30', 'hour')",
      "select * from report_by_period($1, '2026-11-30', '2026-11-01', 'day')",
      "select * from report_by_period($1, '2020-01-01', '2026-11-30', 'day')",
    ]) {
      await expect(db.as(ids.owner, (s) => s.query(sql, [ids.shop]))).rejects.toThrow();
    }
  });
});

describe("report_products", () => {
  it("gives sales, estimated cost, profit and margin per product (spec sample: Lifebuoy soap 110,000 / 85,000 / 25,000 / 22.7%)", async () => {
    const product = (
      await db.asService<{ id: string }>(
        "insert into products (business_id, name, cost_cents, price_cents) values ($1, 'Lifebuoy soap', 8500, 11000) returning id",
        [ids.shop],
      )
    ).rows[0].id;
    await db.asService(
      `insert into entries (business_id, type, category, product_id, quantity, amount_cents, entry_date, created_by)
       values ($1, 'income', 'sales', $2, 1000, $3, '2026-11-18', $4)`,
      [ids.shop, product, rs(110_000), ids.owner],
    );
    const rows = await db.as(ids.owner, async (s) =>
      (await s.query<{ name: string; qty: string; sales: string; est_cost: string; profit: string; margin_pct: string }>(
        "select name, qty, sales, est_cost, profit, margin_pct from report_products($1, '2026-11-01', '2026-11-30')",
        [ids.shop],
      )).rows,
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].name).toBe("Lifebuoy soap");
    expect(Number(rows[0].qty)).toBe(1000);
    expect(Number(rows[0].sales)).toBe(rs(110_000));
    expect(Number(rows[0].est_cost)).toBe(rs(85_000));
    expect(Number(rows[0].profit)).toBe(rs(25_000));
    expect(Number(rows[0].margin_pct)).toBe(22.7);
    // the sale is part of the month's sales too (it was an extra sale in the sample month)
    await db.asService("delete from entries where product_id = $1", [product]);
  });
});

describe("who can read the report functions", () => {
  it("the Owner and the Viewer read every number", async () => {
    for (const user of [ids.owner, ids.viewer]) {
      const rows = await summaryAs(user, ids.shop, "2026-11-01", "2026-11-30");
      expect(rows).toHaveLength(1);
      expect(Number(rows[0].real_profit)).toBe(rs(72_000));
    }
  });

  it("Staff get nothing from any report function, even for today's entries they may add", async () => {
    expect(await summaryAs(ids.staff, ids.shop, "2026-11-01", "2026-11-30")).toHaveLength(0);
    await db.as(ids.staff, async (s) => {
      expect(await count(s, "select * from report_by_category($1, '2026-11-01', '2026-11-30')", [ids.shop])).toBe(0);
      expect(await count(s, "select * from report_by_period($1, '2026-11-01', '2026-11-30', 'month')", [ids.shop])).toBe(0);
      expect(await count(s, "select * from report_products($1, '2026-11-01', '2026-11-30')", [ids.shop])).toBe(0);
    });
  });

  it("another shop's owner sees nothing of this shop (and this shop's owner nothing of theirs)", async () => {
    expect(await summaryAs(ids.other, ids.shop, "2026-11-01", "2026-11-30")).toHaveLength(0);
    const own = await summaryAs(ids.other, ids.otherShop, "2026-11-01", "2026-11-30");
    expect(Number(own[0].income)).toBe(99999900);
    expect(await summaryAs(ids.owner, ids.otherShop, "2026-11-01", "2026-11-30")).toHaveLength(0);
  });

  it("a guest cannot call them at all", async () => {
    await expect(db.as(null, (s) => s.query("select * from report_summary($1, '2026-11-01', '2026-11-30')", [ids.shop]))).rejects.toThrow();
    await expect(db.as(null, (s) => s.query("select * from report_by_category($1, '2026-11-01', '2026-11-30')", [ids.shop]))).rejects.toThrow();
  });
});

describe("P&L lines of the categories", () => {
  it("the default categories got their line: Stock, Ingredients, Fuel = cost of sales; Family use, Owner salary = drawings; the rest = operating", async () => {
    const { rows } = await db.asService<{ key: string; pnl_line: string }>(
      "select key, pnl_line from categories where business_id = $1 and key is not null and type <> 'product'",
      [ids.shop],
    );
    const line = Object.fromEntries(rows.map((r) => [r.key, r.pnl_line]));
    expect(line).toMatchObject({
      sales: "sales", other_income: "other_income", stock: "cost_of_sales",
      family_use: "owner", rent: "operating", electricity: "operating", transport: "operating", wastage: "operating", other: "operating",
    });
    const templates = await db.asService<{ key: string; pnl_line: string }>("select key, pnl_line from categories where business_id is null and key in ('ingredients', 'fuel', 'owner_salary')");
    expect(Object.fromEntries(templates.rows.map((r) => [r.key, r.pnl_line]))).toEqual({ ingredients: "cost_of_sales", fuel: "cost_of_sales", owner_salary: "owner" });
  });

  it("product categories have no line", async () => {
    const { rows } = await db.asService<{ pnl_line: string | null }>("select pnl_line from categories where business_id = $1 and type = 'product'", [ids.shop]);
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => r.pnl_line === null)).toBe(true);
  });

  it("a new category of the owner's gets a sensible line (money in = sales, money out = operating)", async () => {
    await db.as(ids.owner, async (s) => {
      await s.query("insert into categories (business_id, type, name) values ($1, 'income', 'Tuition'), ($1, 'expense', 'Packaging')", [ids.shop]);
    });
    const { rows } = await db.asService<{ name: string; pnl_line: string }>("select name, pnl_line from categories where business_id = $1 and name in ('Tuition', 'Packaging')", [ids.shop]);
    expect(Object.fromEntries(rows.map((r) => [r.name, r.pnl_line]))).toEqual({ Tuition: "sales", Packaging: "operating" });
  });

  it("the owner can move their own category to another line, and reports follow", async () => {
    await db.asService(
      `insert into entries (business_id, type, category, category_id, amount_cents, entry_date, created_by)
       values ($1, 'expense', null, (select id from categories where business_id = $1 and name = 'Packaging'), 20000, '2027-01-10', $2)`,
      [ids.shop, ids.owner],
    );
    let [row] = await summaryAs(ids.owner, ids.shop, "2027-01-01", "2027-01-31");
    expect(Number(row.operating)).toBe(20000);
    await db.as(ids.owner, (s) => s.query("update categories set pnl_line = 'cost_of_sales' where business_id = $1 and name = 'Packaging'", [ids.shop]));
    [row] = await summaryAs(ids.owner, ids.shop, "2027-01-01", "2027-01-31");
    expect(Number(row.cost_of_sales)).toBe(20000);
    expect(Number(row.operating)).toBe(0);
    await db.asService("delete from entries where entry_date = '2027-01-10' and business_id = $1", [ids.shop]);
  });

  it("a money-out category cannot sit on an income line, nor a money-in one on a cost line", async () => {
    await expect(db.as(ids.owner, (s) => s.query("update categories set pnl_line = 'sales' where business_id = $1 and key = 'rent'", [ids.shop]))).rejects.toThrow();
    await expect(db.as(ids.owner, (s) => s.query("update categories set pnl_line = 'operating' where business_id = $1 and key = 'sales'", [ids.shop]))).rejects.toThrow();
    await expect(db.as(ids.owner, (s) => s.query("update categories set pnl_line = 'bogus' where business_id = $1 and key = 'rent'", [ids.shop]))).rejects.toThrow();
  });

  it("a shop made after the migration copies the line from the default categories (a bakery's Ingredients are cost of sales)", async () => {
    const shop = (
      await db.asService<{ id: string }>("insert into businesses (owner_id, name, business_type) values ($1, 'Sweet Bakery', 'bakery') returning id", [ids.other])
    ).rows[0].id;
    const { rows } = await db.asService<{ pnl_line: string }>("select pnl_line from categories where business_id = $1 and key = 'ingredients'", [shop]);
    expect(rows.map((r) => r.pnl_line)).toEqual(["cost_of_sales"]);
    await db.asService("delete from businesses where id = $1", [shop]);
  });
});

describe("upgrading a database that already has shops and entries", () => {
  it("gives existing categories their line, existing LKR shops April as the year start, and keeps every entry", async () => {
    const old = await TestDatabase.create({ stopBefore: "0015" });
    try {
      const owner = await old.createUser("Old Owner");
      const shop = (
        await old.as(owner, async (s) => (await s.query<{ id: string }>("insert into businesses (owner_id, name) values ($1, 'Old Shop') returning id", [owner])).rows[0].id)
      );
      const usd = (
        await old.asService<{ id: string }>("insert into businesses (owner_id, name, currency) values ($1, 'Dollar Shop', 'USD') returning id", [owner])
      ).rows[0].id;
      await old.asService("insert into categories (business_id, type, name) values ($1, 'expense', 'Tea and biscuits')", [shop]);
      await old.asService("insert into entries (business_id, type, category, amount_cents, entry_date, created_by) values ($1, 'expense', 'stock', 5000, '2026-11-03', $2)", [shop, owner]);

      await old.migrate("0015");

      const lines = await old.asService<{ key: string | null; name: string | null; pnl_line: string }>(
        "select key, name, pnl_line from categories where business_id = $1 and type <> 'product'",
        [shop],
      );
      const byKey = Object.fromEntries(lines.rows.map((r) => [r.key ?? r.name, r.pnl_line]));
      expect(byKey).toMatchObject({ stock: "cost_of_sales", "Tea and biscuits": "operating", sales: "sales", other_income: "other_income" });
      expect(lines.rows.every((r) => r.pnl_line)).toBe(true);

      const years = await old.asService<{ id: string; year_start_month: number }>("select id, year_start_month from businesses where id in ($1, $2)", [shop, usd]);
      expect(Object.fromEntries(years.rows.map((r) => [r.id, r.year_start_month]))).toEqual({ [shop]: 4, [usd]: 1 });
      expect((await old.asService<{ n: number }>("select count(*)::int as n from entries")).rows[0].n).toBe(1);
    } finally {
      await old.close();
    }
  }, 60_000);

  it("a new Sri Lankan shop starts its year in April, a shop in another currency in January", async () => {
    const lkr = (await db.asService<{ year_start_month: number }>("select year_start_month from businesses where id = $1", [ids.shop])).rows[0];
    expect(lkr.year_start_month).toBe(4);
    const usd = (
      await db.asService<{ year_start_month: number }>("insert into businesses (owner_id, name, currency) values ($1, 'Dollar Shop', 'USD') returning year_start_month", [ids.other])
    ).rows[0];
    expect(usd.year_start_month).toBe(1);
    await db.asService("delete from businesses where name = 'Dollar Shop'");
  });

  it("the tax-year month and the report details must be valid", async () => {
    await expect(db.as(ids.owner, (s) => s.query("update businesses set year_start_month = 13 where id = $1", [ids.shop]))).rejects.toThrow();
    await expect(db.as(ids.owner, (s) => s.query("update businesses set report_details = '[]'::jsonb where id = $1", [ids.shop]))).rejects.toThrow();
    await db.as(ids.owner, (s) =>
      s.query(`update businesses set report_details = '{"owner_name": "Kamala", "include_notes": true}'::jsonb, year_start_month = 1 where id = $1`, [ids.shop]),
    );
    const { rows } = await db.asService<{ report_details: { owner_name: string } }>("select report_details from businesses where id = $1", [ids.shop]);
    expect(rows[0].report_details.owner_name).toBe("Kamala");
    await db.asService("update businesses set year_start_month = 4 where id = $1", [ids.shop]);
  });
});

describe("reports made (report_exports)", () => {
  let exportId = "";
  const insertExport = (user: string, shop: string, extra = "") =>
    db.as(user, async (s) => {
      const { rows } = await s.query<{ id: string }>(
        `insert into report_exports (business_id, kind, period_start, period_end, format, language ${extra ? ", verify_code, summary, expires_at" : ""})
         values ($1, 'bank', '2026-06-01', '2026-11-30', 'pdf', 'en' ${extra})
         returning id`,
        [shop],
      );
      return rows[0].id;
    });

  it("the Owner and the Viewer can log a report; Staff and strangers cannot", async () => {
    exportId = await insertExport(ids.owner, ids.shop, ", 'ABCDEFGH23', '{\"income\": 650000}'::jsonb, now() + interval '90 days'");
    await insertExport(ids.viewer, ids.shop);
    await expect(insertExport(ids.staff, ids.shop)).rejects.toThrow();
    await expect(insertExport(ids.other, ids.shop)).rejects.toThrow();
    await expect(insertExport(ids.owner, ids.otherShop)).rejects.toThrow();
  });

  it("the Owner and the Viewer read the list; Staff and strangers see nothing", async () => {
    for (const [user, want] of [[ids.owner, 2], [ids.viewer, 2], [ids.staff, 0], [ids.other, 0]] as const) {
      expect(await db.as(user, (s) => count(s, "select id from report_exports"))).toBe(want);
    }
  });

  it("a code must be 10 letters from A-Z and 2-7 and needs its totals and an expiry date", async () => {
    await expect(insertExport(ids.owner, ids.shop, ", 'abc', '{}'::jsonb, now()")).rejects.toThrow();
    await expect(insertExport(ids.owner, ids.shop, ", 'ABCDEFGH10', '{}'::jsonb, now()")).rejects.toThrow();
    await expect(
      db.as(ids.owner, (s) =>
        s.query(`insert into report_exports (business_id, kind, period_start, period_end, format, language, verify_code)
                 values ($1, 'bank', '2026-06-01', '2026-11-30', 'pdf', 'en', 'ZZZZZZZZ22')`, [ids.shop]),
      ),
    ).rejects.toThrow();
  });

  it("only the Owner can switch a code off, and nobody can change what it shows", async () => {
    await expect(db.as(ids.viewer, (s) => s.query("update report_exports set revoked = true where id = $1", [exportId]))).resolves.toBeDefined();
    expect((await db.asService<{ revoked: boolean }>("select revoked from report_exports where id = $1", [exportId])).rows[0].revoked).toBe(false);
    await expect(db.as(ids.owner, (s) => s.query(`update report_exports set summary = '{"income": 1}'::jsonb where id = $1`, [exportId]))).rejects.toThrow();
    await expect(db.as(ids.owner, (s) => s.query("update report_exports set expires_at = now() + interval '9 years' where id = $1", [exportId]))).rejects.toThrow();
  });

  it("the public check shows 'valid' with the totals, then 'revoked' with no numbers once the Owner switches it off", async () => {
    const check = () =>
      db.as(null, async (s) => (await s.query<{ status: string; shop: string; kind: string; summary: { income: number } | null }>("select status, shop, kind, summary from verify_report('abcdefgh23')")).rows);
    const valid = await check();
    expect(valid).toHaveLength(1);
    expect(valid[0]).toMatchObject({ status: "valid", shop: "Kamala Stores", kind: "bank" });
    expect(valid[0].summary).toEqual({ income: 650000 });

    await db.as(ids.owner, (s) => s.query("update report_exports set revoked = true where id = $1", [exportId]));
    const revoked = await check();
    expect(revoked[0].status).toBe("revoked");
    expect(revoked[0].summary).toBeNull();
    await db.as(ids.owner, (s) => s.query("update report_exports set revoked = false where id = $1", [exportId]));
  });

  it("a code past its date shows 'expired' with no numbers; an unknown code shows nothing", async () => {
    await db.asService("update report_exports set expires_at = now() - interval '1 day' where id = $1", [exportId]);
    const rows = await db.as(null, async (s) => (await s.query<{ status: string; summary: unknown }>("select status, summary from verify_report('ABCDEFGH23')")).rows);
    expect(rows[0]).toEqual({ status: "expired", summary: null });
    expect(await db.as(null, (s) => count(s, "select * from verify_report('QQQQQQQQQQ')"))).toBe(0);
  });

  it("the check page reads nothing else: a guest cannot read the table", async () => {
    expect(await db.as(null, (s) => count(s, "select id from report_exports"))).toBe(0);
  });

  it("the admin sees how many reports were made by kind, and nobody else may ask", async () => {
    const rows = await db.as(ids.admin, async (s) => (await s.query<{ kind: string; made: string }>("select kind, made from admin_report_counts(30)")).rows);
    expect(rows).toEqual([{ kind: "bank", made: 2 }]);
    await expect(db.as(ids.owner, (s) => s.query("select * from admin_report_counts(30)"))).rejects.toThrow();
    await expect(db.as(null, (s) => s.query("select * from admin_report_counts(30)"))).rejects.toThrow();
  });

  it("the admin cannot read a report's content from the table", async () => {
    expect(await db.as(ids.admin, (s) => count(s, "select id from report_exports"))).toBe(0);
  });

  it("deleting a Viewer's account keeps the shop's list (the 'made by' column lets go)", async () => {
    const viewer = await db.createUser("Short-lived Viewer");
    await db.asService("insert into business_members (business_id, user_id, role) values ($1, $2, 'viewer')", [ids.shop, viewer]);
    const id = await insertExport(viewer, ids.shop);
    await db.asService("delete from auth.users where id = $1", [viewer]);
    const { rows } = await db.asService<{ created_by: string | null }>("select created_by from report_exports where id = $1", [id]);
    expect(rows).toEqual([{ created_by: null }]);
  });
});

describe("the monthly email schedule", () => {
  const save = (user: string, shop: string, kind = "monthly", day = 5) =>
    db.as(user, (s) => s.query("insert into report_schedules (business_id, kind, send_day, language) values ($1, $2, $3, 'si') on conflict (business_id, kind) do update set send_day = excluded.send_day", [shop, kind, day]));

  it("only the Owner can set it up, for their own shop, with a day from 1 to 28", async () => {
    await save(ids.owner, ids.shop);
    await expect(save(ids.viewer, ids.shop, "pnl")).rejects.toThrow();
    await expect(save(ids.staff, ids.shop, "pnl")).rejects.toThrow();
    await expect(save(ids.other, ids.shop, "pnl")).rejects.toThrow();
    await expect(save(ids.owner, ids.shop, "pnl", 31)).rejects.toThrow();
    await expect(save(ids.owner, ids.shop, "year_end")).rejects.toThrow();
  });

  it("the Owner reads it; the Viewer, Staff and strangers do not", async () => {
    for (const [user, want] of [[ids.owner, 1], [ids.viewer, 0], [ids.staff, 0], [ids.other, 0]] as const) {
      expect(await db.as(user, (s) => count(s, "select * from report_schedules"))).toBe(want);
    }
  });
});

describe("feature switches", () => {
  it("the 10 report switches are added Off, the four free reports are locked free, the Pro ones are Pro", async () => {
    const { rows } = await db.asService<{ key: string; status: string; min_plan: string; locked_free: boolean }>(
      "select key, status, min_plan, locked_free from feature_flags where key like 'report\\_%' order by key",
    );
    expect(rows.map((r) => r.key)).toEqual([
      "report_bank", "report_daily", "report_email", "report_excel", "report_expenses", "report_monthly",
      "report_pnl", "report_products", "report_real_profit", "report_year_end",
    ]);
    expect(rows.every((r) => r.status === "off")).toBe(true);
    const free = rows.filter((r) => r.min_plan === "free").map((r) => r.key);
    expect(free).toEqual(["report_daily", "report_expenses", "report_monthly", "report_real_profit"]);
    expect(rows.filter((r) => r.min_plan === "free").every((r) => r.locked_free)).toBe(true);
    expect(rows.filter((r) => r.min_plan === "pro").every((r) => !r.locked_free)).toBe(true);
  });

  it("PDF download of reports is free for ever now", async () => {
    const { rows } = await db.asService<{ min_plan: string; locked_free: boolean }>("select min_plan, locked_free from feature_flags where key = 'pdf_reports'");
    expect(rows[0]).toEqual({ min_plan: "free", locked_free: true });
  });
});
