import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { TestDatabase, type Session } from "./helpers/test-database";

/**
 * The five new calculator tools (spec D1.1, migration 0013): each shop's low-margin
 * limit and the list of products under it, the business templates anyone can read
 * and only the admin can change, and the five switches that start Off.
 */

let db: TestDatabase;
const ids = { admin: "", owner: "", staff: "", viewer: "", other: "", shop: "", otherShop: "" };

async function count(s: Session, sql: string, params: unknown[] = []): Promise<number> {
  const { rows } = await s.query<{ n: number }>(`select count(*)::int as n from (${sql}) q`, params);
  return rows[0].n;
}

interface LowRow {
  name: string;
  margin_pct: string;
  level: string;
}

const lowProducts = (user: string, shop: string) =>
  db.as(user, async (s) => (await s.query<LowRow>("select name, margin_pct::text, level from low_margin_products($1)", [shop])).rows);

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
  ids.shop = await shop(ids.owner, "Main Shop");
  ids.otherShop = await shop(ids.other, "Other Shop");
  await db.asService("insert into business_members (business_id, user_id, role) values ($1, $2, 'staff'), ($1, $3, 'viewer')", [ids.shop, ids.staff, ids.viewer]);

  // Cents. Milk 1,200 → 1,250 (Low 4.0%), Pen 50 → 40 (Loss −25.0%), Rice 100 → 150 (33.3%, fine).
  const product = (shop: string, name: string, cost: number, price: number, extra = "") =>
    db.asService(`insert into products (business_id, name, cost_cents, price_cents${extra ? ", archived" : ""}) values ($1, $2, $3, $4${extra ? ", true" : ""})`, [shop, name, cost, price]);
  await product(ids.shop, "Milk", 120_000, 125_000);
  await product(ids.shop, "Pen", 5_000, 4_000);
  await product(ids.shop, "Rice", 10_000, 15_000);
  await product(ids.shop, "Old soap", 10_000, 9_000, "archived");
  await product(ids.shop, "Free sample", 1_000, 0);
  await product(ids.otherShop, "Other loss", 9_000, 5_000);
}, 60_000);

afterAll(async () => {
  await db?.close();
});

describe("Each shop's low-margin limit", () => {
  it("starts at 10% and the owner can change it", async () => {
    const limit = async () => (await db.asService<{ v: string }>("select low_margin_pct::text as v from businesses where id = $1", [ids.shop])).rows[0].v;
    expect(await limit()).toBe("10.00");
    await db.as(ids.owner, (s) => s.query("update businesses set low_margin_pct = 25.5 where id = $1", [ids.shop]));
    expect(await limit()).toBe("25.50");
    await db.as(ids.owner, (s) => s.query("update businesses set low_margin_pct = 10 where id = $1", [ids.shop]));
  });

  it("must stay from 0 up to (not including) 100", async () => {
    for (const bad of ["-1", "100", "150"]) {
      await expect(db.as(ids.owner, (s) => s.query(`update businesses set low_margin_pct = ${bad} where id = $1`, [ids.shop]))).rejects.toThrow(/low_margin_pct/);
    }
    for (const good of ["0", "99.99"]) {
      await db.as(ids.owner, (s) => s.query(`update businesses set low_margin_pct = ${good} where id = $1`, [ids.shop]));
    }
    await db.as(ids.owner, (s) => s.query("update businesses set low_margin_pct = 10 where id = $1", [ids.shop]));
  });

  it("only the owner of the shop can change it", async () => {
    for (const who of [ids.staff, ids.viewer, ids.other]) {
      await db.as(who, (s) => s.query("update businesses set low_margin_pct = 50 where id = $1", [ids.shop]));
    }
    expect((await db.asService<{ v: string }>("select low_margin_pct::text as v from businesses where id = $1", [ids.shop])).rows[0].v).toBe("10.00");
  });
});

describe("low_margin_products()", () => {
  it("lists the loss and the low product, worst first, with the spec's numbers", async () => {
    expect(await lowProducts(ids.owner, ids.shop)).toEqual([
      { name: "Pen", margin_pct: "-25.0", level: "loss" },
      { name: "Milk", margin_pct: "4.0", level: "low" },
    ]);
  });

  it("leaves out healthy products, archived products and products with no price", async () => {
    const names = (await lowProducts(ids.owner, ids.shop)).map((row) => row.name);
    expect(names).not.toContain("Rice");
    expect(names).not.toContain("Old soap");
    expect(names).not.toContain("Free sample");
  });

  it("follows the shop's own limit", async () => {
    await db.as(ids.owner, (s) => s.query("update businesses set low_margin_pct = 40 where id = $1", [ids.shop]));
    expect((await lowProducts(ids.owner, ids.shop)).map((row) => row.name)).toEqual(["Pen", "Milk", "Rice"]);
    await db.as(ids.owner, (s) => s.query("update businesses set low_margin_pct = 0 where id = $1", [ids.shop]));
    expect((await lowProducts(ids.owner, ids.shop)).map((row) => row.name)).toEqual(["Pen"]);
    await db.as(ids.owner, (s) => s.query("update businesses set low_margin_pct = 10 where id = $1", [ids.shop]));
  });

  it("members of the shop get rows, other shops and visitors get none", async () => {
    expect(await lowProducts(ids.viewer, ids.shop)).toHaveLength(2);
    expect(await lowProducts(ids.other, ids.shop)).toHaveLength(0);
    expect(await lowProducts(ids.owner, ids.otherShop)).toHaveLength(0);
    expect((await lowProducts(ids.other, ids.otherShop)).map((row) => row.name)).toEqual(["Other loss"]);
  });

  it("a visitor without a login cannot call it", async () => {
    await expect(db.as(null, (s) => s.query("select * from low_margin_products($1)", [ids.shop]))).rejects.toThrow(/permission denied/);
  });
});

describe("Templates by business type", () => {
  it("the 8 starting templates are there, with the bakery rows from the spec", async () => {
    const rows = (await db.asService<{ key: string; cost_rows: string[] }>("select key, cost_rows from calculator_templates order by sort")).rows;
    expect(rows.map((row) => row.key)).toEqual(["grocery", "bakery", "restaurant", "salon", "hardware", "tailoring", "three_wheeler", "online_seller"]);
    expect(rows.find((row) => row.key === "bakery")?.cost_rows).toEqual(["ingredients", "gas", "packaging", "electricity", "transport"]);
  });

  it("anyone reads the active ones, also a visitor with no login", async () => {
    expect(await db.as(null, (s) => count(s, "select 1 from calculator_templates"))).toBe(8);
    expect(await db.as(ids.owner, (s) => count(s, "select 1 from calculator_templates"))).toBe(8);
  });

  it("a hidden template is seen only by the admin", async () => {
    await db.asService("update calculator_templates set active = false where key = 'salon'");
    expect(await db.as(null, (s) => count(s, "select 1 from calculator_templates"))).toBe(7);
    expect(await db.as(ids.admin, (s) => count(s, "select 1 from calculator_templates"))).toBe(8);
    await db.asService("update calculator_templates set active = true where key = 'salon'");
  });

  it("only the admin can add, change or remove a template", async () => {
    for (const who of [null, ids.owner, ids.staff]) {
      await expect(
        db.as(who, (s) => s.query("insert into calculator_templates (key, cost_rows) values ('pharmacy', '{stock}')")),
      ).rejects.toThrow();
    }
    // A change by a non-admin touches no row (row-level security hides it).
    await db.as(ids.owner, (s) => s.query("update calculator_templates set cost_rows = '{other}' where key = 'bakery'"));
    await db.as(ids.owner, (s) => s.query("delete from calculator_templates where key = 'bakery'"));
    expect((await db.asService<{ n: number }>("select cardinality(cost_rows) as n from calculator_templates where key = 'bakery'")).rows[0].n).toBe(5);

    await db.as(ids.admin, (s) => s.query("insert into calculator_templates (key, cost_rows, sort) values ('pharmacy', '{stock,rent}', 9)"));
    await db.as(ids.admin, (s) => s.query("update calculator_templates set cost_rows = '{stock,rent,salary}' where key = 'pharmacy'"));
    await db.as(ids.admin, (s) => s.query("delete from calculator_templates where key = 'pharmacy'"));
  });

  it("a template needs a clean key and from 1 to 12 cost rows, and only the four calculators", async () => {
    const insert = (key: string, rows: string, calculator = "profit") =>
      db.asService(`insert into calculator_templates (key, cost_rows, calculator) values ($1, '${rows}', $2)`, [key, calculator]);
    await expect(insert("Bad Key", "{stock}")).rejects.toThrow();
    await expect(insert("empty_rows", "{}")).rejects.toThrow();
    await expect(insert("too_many", "{a,b,c,d,e,f,g,h,i,j,k,l,m}")).rejects.toThrow();
    await expect(insert("wrong_tool", "{stock}", "vat")).rejects.toThrow();
    await insert("twelve_rows", "{a,b,c,d,e,f,g,h,i,j,k,l}");
    await db.asService("delete from calculator_templates where key = 'twelve_rows'");
  });
});

describe("The five new switches", () => {
  const keys = ["price_slider", "discount_check", "margin_vat", "low_margin_alert", "business_templates"];
  const enabled = (user: string | null, key: string) =>
    db.as(user, async (s) => (await s.query<{ e: boolean }>("select feature_enabled($1) as e", [key])).rows[0].e);

  it("start switched Off for everybody", async () => {
    const rows = (await db.asService<{ key: string; status: string; min_plan: string }>("select key, status, min_plan from feature_flags where key = any($1)", [keys])).rows;
    expect(rows).toHaveLength(5);
    expect(rows.every((row) => row.status === "off" && row.min_plan === "free")).toBe(true);
    for (const key of keys) {
      expect(await enabled(null, key)).toBe(false);
      expect(await enabled(ids.owner, key)).toBe(false);
    }
  });

  it("four are free for ever and can never move to Pro; the low-margin alert is only free for now", async () => {
    const locked = (await db.asService<{ key: string }>("select key from feature_flags where key = any($1) and locked_free order by key", [keys])).rows.map((row) => row.key);
    expect(locked).toEqual(["business_templates", "discount_check", "margin_vat", "price_slider"]);
    await expect(db.asService("update feature_flags set min_plan = 'pro' where key = 'margin_vat'")).rejects.toThrow(/feature_flags_check|locked/);
    await db.asService("update feature_flags set min_plan = 'pro' where key = 'low_margin_alert'");
    await db.asService("update feature_flags set min_plan = 'free' where key = 'low_margin_alert'");
  });

  it("reach visitors and users once the admin switches them On, and stop at once when switched Off", async () => {
    await db.as(ids.admin, (s) => s.query("update feature_flags set status = 'on' where key = 'discount_check'"));
    expect(await enabled(null, "discount_check")).toBe(true);
    expect(await enabled(ids.owner, "discount_check")).toBe(true);
    expect(await enabled(null, "margin_vat")).toBe(false);
    expect(await db.as(ids.owner, async (s) => (await s.query<{ f: string[] }>("select my_features() as f")).rows[0].f)).toContain("discount_check");

    await db.as(ids.admin, (s) => s.query("update feature_flags set status = 'off' where key = 'discount_check'"));
    expect(await enabled(null, "discount_check")).toBe(false);
  });

  it("only the admin can switch one", async () => {
    await db.as(ids.owner, (s) => s.query("update feature_flags set status = 'on' where key = 'price_slider'"));
    expect(await enabled(null, "price_slider")).toBe(false);
  });
});
