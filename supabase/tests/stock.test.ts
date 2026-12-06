import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { TestDatabase } from "./helpers/test-database";

/**
 * Stock, batches, open packs and suppliers (Part D11), migration 0017.
 *
 * The first block is the document's worked example, the urea in a fertilizer shop:
 * every number there must come out exactly the same (money is in cents here, so
 * Rs 1,200 is 120,000). The blocks after it prove the rules: who may do what, that
 * stock never goes below zero, that nothing is deleted, and that a shop without
 * stock keeps its old report numbers.
 */

let db: TestDatabase;
const id = { owner: "", staff: "", viewer: "", stranger: "", freeOwner: "", shop: "", plainShop: "", salonShop: "", freeShop: "" };
const rs = (rupees: number) => rupees * 100;
const n = (value: unknown) => Number(value);

const call = <T = Record<string, unknown>>(user: string | null, sql: string, params: unknown[] = []) =>
  db.as(user, async (s) => (await s.query<T>(sql, params)).rows);
const service = <T = Record<string, unknown>>(sql: string, params: unknown[] = []) => db.asService<T>(sql, params).then((r) => r.rows);

const newShop = (owner: string, name: string, type: string) =>
  call<{ id: string }>(owner, "insert into businesses (owner_id, name, business_type) values ($1, $2, $3) returning id", [owner, name, type]).then((r) => r[0].id);

const newProduct = async (shop: string, name: string, fields: { unit?: string; pack?: number; loose?: string; loosePrice?: number; low?: number; price?: number } = {}) =>
  (
    await service<{ id: string }>(
      `insert into products (business_id, name, cost_cents, price_cents, unit, pack_size, loose_unit, loose_price_cents, low_stock_level)
       values ($1, $2, 0, $3, $4, $5, $6, $7, $8) returning id`,
      [shop, name, fields.price ?? 0, fields.unit ?? "piece", fields.pack ?? null, fields.loose ?? null, fields.loosePrice ?? null, fields.low ?? null],
    )
  )[0].id;

/** stock_in with named arguments. */
const stockIn = (
  user: string,
  shop: string,
  product: string,
  a: { qty: number; cost: number; price: number; loosePrice?: number; extra?: number; extraPer?: string; supplier?: string; bill?: string; expiry?: string; paid?: number; due?: string; date: string; opening?: boolean },
) =>
  call<{ stock_in: string }>(
    user,
    `select stock_in(b => $1, p_product => $2, p_qty => $3, p_unit_cost => $4, p_price => $5, p_loose_price => $6, p_extra => $7, p_extra_per => $8,
                     p_supplier => $9, p_bill => $10, p_expiry => $11, p_paid => $12, p_due => $13, p_date => $14, p_opening => $15)`,
    [shop, product, a.qty, a.cost, a.price, a.loosePrice ?? null, a.extra ?? 0, a.extraPer ?? "unit", a.supplier ?? null, a.bill ?? null, a.expiry ?? null, a.paid ?? 0, a.due ?? null, a.date, a.opening ?? false],
  ).then((r) => r[0].stock_in);

const sell = (user: string, shop: string, product: string, qty: number, opts: { loose?: boolean; date: string; batch?: string; price?: number }) =>
  call<{ record_sale: string }>(user, "select record_sale(b => $1, p_product => $2, p_qty => $3, p_loose => $4, p_date => $5, p_batch => $6, p_price => $7)", [
    shop, product, qty, opts.loose ?? false, opts.date, opts.batch ?? null, opts.price ?? null,
  ]).then((r) => r[0].record_sale);

const batchesOf = (product: string) =>
  service<{ id: string; qty_left: string; loose_left: string; cancelled: boolean; received_on: string }>(
    "select id, qty_left, loose_left, cancelled, to_char(received_on, 'YYYY-MM-DD') received_on from stock_batches where product_id = $1 order by received_on, created_at",
    [product],
  );
const movementsOf = (entry: string) =>
  service<{ kind: string; qty: string; loose_qty: string; value_cents: string; amount_cents: string; corrects_id: string | null }>(
    "select kind, qty, loose_qty, value_cents, amount_cents, corrects_id from stock_movements where entry_id = $1 order by id",
    [entry],
  );
const summary = (user: string, shop: string, d1: string, d2: string) =>
  call<Record<string, string | number>>(user, "select * from report_summary($1, $2, $3)", [shop, d1, d2]).then((r) => r[0]);

const wanted: Record<string, { stock: boolean; batches: boolean; open_packs: boolean; expiry: boolean }> = {
  agro: { stock: true, batches: true, open_packs: true, expiry: true },
  pharmacy: { stock: true, batches: true, open_packs: true, expiry: true },
  grocery: { stock: true, batches: true, open_packs: true, expiry: true },
  hardware: { stock: true, batches: true, open_packs: true, expiry: false },
  shop: { stock: true, batches: true, open_packs: false, expiry: false },
  clothes: { stock: true, batches: true, open_packs: false, expiry: false },
  home: { stock: false, batches: false, open_packs: true, expiry: true },
  bakery: { stock: false, batches: false, open_packs: true, expiry: true },
  restaurant: { stock: false, batches: false, open_packs: true, expiry: true },
  salon: { stock: false, batches: false, open_packs: false, expiry: false },
  service: { stock: false, batches: false, open_packs: false, expiry: false },
  transport: { stock: false, batches: false, open_packs: false, expiry: false },
  other: { stock: false, batches: false, open_packs: false, expiry: false },
};

beforeAll(async () => {
  db = await TestDatabase.create();
  id.owner = await db.createUser("Pro Owner");
  id.staff = await db.createUser("Staff");
  id.viewer = await db.createUser("Viewer");
  id.stranger = await db.createUser("Stranger");
  id.freeOwner = await db.createUser("Free Owner");
  await service(
    `insert into subscriptions (user_id, plan_code, gateway, gateway_subscription_id, status, currency, current_period_end)
     values ($1, 'pro_monthly', 'paddle', 'sub_stock_owner', 'active', 'USD', now() + interval '20 days')`,
    [id.owner],
  );
  id.shop = await newShop(id.owner, "Urea Shop", "agro");
  id.plainShop = await newShop(id.owner, "Plain Shop", "shop");
  id.salonShop = await newShop(id.owner, "Salon", "salon");
  id.freeShop = await newShop(id.freeOwner, "Free Agro", "agro");
  for (const shop of [id.shop, id.plainShop]) {
    await service("insert into business_members (business_id, user_id, role) values ($1, $2, 'staff'), ($1, $3, 'viewer')", [shop, id.staff, id.viewer]);
  }
  await service("update feature_flags set status = 'on' where key = 'stock'");
}, 120_000);

afterAll(async () => {
  await db?.close();
});

// ===================================================================================
describe("the settings of each business type", () => {
  it("every one of the 13 types has the defaults of the document's table", async () => {
    for (const [type, expected] of Object.entries(wanted)) {
      const [row] = await service<{ d: Record<string, boolean> }>("select stock_defaults($1) as d", [type]);
      expect(row.d, type).toEqual({ ...expected, staff_stock_in: false });
    }
  });

  it("'Staff can do stock in' is Off for every type", async () => {
    for (const type of Object.keys(wanted)) {
      const [row] = await service<{ d: { staff_stock_in: boolean } }>("select stock_defaults($1) as d", [type]);
      expect(row.d.staff_stock_in, type).toBe(false);
    }
  });

  it("a new shop gets its type's defaults, the owner's own choice wins, and a type change follows the new type", async () => {
    const config = async (shop: string) => (await call<{ c: Record<string, boolean> }>(id.owner, "select stock_config($1) as c", [shop]))[0].c;
    expect(await config(id.shop)).toEqual({ stock: true, batches: true, open_packs: true, expiry: true, staff_stock_in: false });
    expect(await config(id.salonShop)).toMatchObject({ stock: false, open_packs: false });

    await call(id.owner, "update businesses set stock_settings = $2 where id = $1", [id.plainShop, JSON.stringify({ open_packs: true })]);
    expect(await config(id.plainShop)).toMatchObject({ stock: true, open_packs: true, expiry: false });

    await call(id.owner, "update businesses set business_type = 'salon' where id = $1", [id.plainShop]);
    expect(await config(id.plainShop)).toMatchObject({ stock: false, open_packs: true });
    await call(id.owner, "update businesses set business_type = 'shop', stock_settings = '{}' where id = $1", [id.plainShop]);
    expect(await config(id.plainShop)).toEqual({ stock: true, batches: true, open_packs: false, expiry: false, staff_stock_in: false });
  });

  it("only the five known switches, each true or false, are accepted", async () => {
    await expect(call(id.owner, "update businesses set stock_settings = $2 where id = $1", [id.plainShop, JSON.stringify({ colour: true })])).rejects.toThrow();
    await expect(call(id.owner, "update businesses set stock_settings = $2 where id = $1", [id.plainShop, JSON.stringify({ stock: "yes" })])).rejects.toThrow();
    await expect(call(id.owner, "update businesses set stock_settings = $2 where id = $1", [id.plainShop, JSON.stringify([true])])).rejects.toThrow();
  });

  it("only the owner can change them", async () => {
    const changed = await call(id.staff, "update businesses set stock_settings = '{\"stock\": false}' where id = $1 returning id", [id.plainShop]);
    expect(changed).toHaveLength(0);
  });
});

// ===================================================================================
describe("the worked example: urea in a fertilizer shop", () => {
  const ex = { urea: "", supplier: "", oldBatch: "", newBatch: "", looseSale: "", bagSale: "", stockInEntry: "" };

  beforeAll(async () => {
    ex.urea = await newProduct(id.shop, "Urea", { unit: "bag", pack: 50, loose: "kg", loosePrice: rs(240), price: rs(11_100), low: 5 });
    ex.supplier = (await call<{ id: string }>(id.owner, "insert into suppliers (business_id, name, phone) values ($1, 'Agro Supplies', '0771234567') returning id", [id.shop]))[0].id;
  });

  it("1. two batches: the old opening stock and the new load with a bill, paid in part", async () => {
    ex.oldBatch = await stockIn(id.owner, id.shop, ex.urea, { qty: 10, cost: rs(10_700), extra: rs(20), price: rs(11_100), loosePrice: rs(240), date: "2026-12-01", opening: true });
    ex.newBatch = await stockIn(id.owner, id.shop, ex.urea, {
      qty: 100, cost: rs(11_000), extra: rs(20), price: rs(11_600), loosePrice: rs(245), supplier: ex.supplier, bill: "B-1042", paid: rs(600_000), due: "2026-12-31", date: "2026-12-05",
    });

    const [old] = await service<{ cost_cents: string; total_cost_cents: string; paid_cents: string }>("select cost_cents, total_cost_cents, paid_cents from stock_batches where id = $1", [ex.oldBatch]);
    expect(n(old.cost_cents)).toBe(rs(10_720));
    const [fresh] = await service<{ cost_cents: string; total_cost_cents: string; paid_cents: string }>("select cost_cents, total_cost_cents, paid_cents from stock_batches where id = $1", [ex.newBatch]);
    expect(n(fresh.cost_cents)).toBe(rs(11_020));
    expect(n(fresh.total_cost_cents)).toBe(rs(1_102_000));
    expect(n(fresh.paid_cents)).toBe(rs(600_000));

    // The 600,000 paid on delivery is one money-out entry; opening stock made none.
    const entries = await service<{ id: string; amount_cents: string; type: string }>("select id, amount_cents, type from entries where business_id = $1", [id.shop]);
    expect(entries).toHaveLength(1);
    expect(n(entries[0].amount_cents)).toBe(rs(600_000));
    expect(entries[0].type).toBe("expense");
    ex.stockInEntry = entries[0].id;
    // The new batch's prices become the product's current prices.
    const [product] = await service<{ price_cents: string; loose_price_cents: string; track_stock: boolean }>("select price_cents, loose_price_cents, track_stock from products where id = $1", [ex.urea]);
    expect([n(product.price_cents), n(product.loose_price_cents), product.track_stock]).toEqual([rs(11_600), rs(245), true]);
  });

  it("2a. 5 kg loose: no loose stock yet, so it opens 1 old bag and sells 5 kg at 240: money in 1,200, cost 1,072, profit 128", async () => {
    ex.looseSale = await sell(id.owner, id.shop, ex.urea, 5, { loose: true, date: "2026-12-05" });
    const [entry] = await service<{ amount_cents: string }>("select amount_cents from entries where id = $1", [ex.looseSale]);
    expect(n(entry.amount_cents)).toBe(rs(1_200));
    const sale = (await movementsOf(ex.looseSale)).filter((m) => m.kind === "sale");
    expect(sale).toHaveLength(1);
    expect(n(sale[0].value_cents)).toBe(-rs(1_072));
    expect(n(sale[0].amount_cents)).toBe(rs(1_200));

    const [old] = await batchesOf(ex.urea);
    expect([n(old.qty_left), n(old.loose_left)]).toEqual([9, 45]);
    const opened = await service<{ kind: string; qty: string; loose_qty: string; value_cents: string }>("select kind, qty, loose_qty, value_cents from stock_movements where batch_id = $1 and kind = 'open'", [ex.oldBatch]);
    expect(opened.map((m) => [n(m.qty), n(m.loose_qty), n(m.value_cents)])).toEqual([[-1, 50, 0]]);
  });

  it("2b. 12 bags: oldest first, 9 old bags at 11,100 and 3 new bags at 11,600: money in 134,700, cost 129,540, profit 5,160", async () => {
    ex.bagSale = await sell(id.owner, id.shop, ex.urea, 12, { date: "2026-12-05" });
    const [entry] = await service<{ amount_cents: string }>("select amount_cents from entries where id = $1", [ex.bagSale]);
    expect(n(entry.amount_cents)).toBe(rs(134_700));
    const moves = await movementsOf(ex.bagSale);
    expect(moves.map((m) => n(m.qty))).toEqual([-9, -3]);
    expect(moves.reduce((sum, m) => sum + n(m.value_cents), 0)).toBe(-rs(129_540));
    expect(moves.reduce((sum, m) => sum + n(m.amount_cents), 0)).toBe(rs(134_700));
  });

  it("3. profit by batch: old 3,548 (sales 101,100, cost 97,552) and new 1,740 (3 bags × 580)", async () => {
    const rows = await call<Record<string, string>>(id.owner, "select * from batch_profit($1, '2026-12-01', '2026-12-31')", [id.shop]);
    expect(rows).toHaveLength(2);
    const [old, fresh] = rows;
    expect([n(old.sales_cents), n(old.cost_of_sales_cents), n(old.profit_cents)]).toEqual([rs(101_100), rs(97_552), rs(3_548)]);
    expect([n(fresh.sales_cents), n(fresh.cost_of_sales_cents), n(fresh.profit_cents)]).toEqual([rs(34_800), rs(33_060), rs(1_740)]);
  });

  it("3. profit is right: 135,900 in, 130,612 cost of goods sold, 5,288 profit; the 600,000 paid is not a cost", async () => {
    const s = await summary(id.owner, id.shop, "2026-12-01", "2026-12-31");
    expect(n(s.sales)).toBe(rs(135_900));
    expect(n(s.cost_of_sales)).toBe(rs(130_612));
    expect(n(s.gross_profit)).toBe(rs(5_288));
    expect(n(s.real_profit)).toBe(rs(5_288));
    expect(n(s.operating)).toBe(0);
    // The stock-in payment still counts as a record (and a day), just not as a profit cost.
    expect(n(s.entries)).toBe(3);

    const categories = await call<{ key: string; total: string; counts_as: string }>(id.owner, "select key, total, counts_as from report_by_category($1, '2026-12-01', '2026-12-31') where type = 'expense'", [id.shop]);
    expect(categories.map((c) => [c.key, n(c.total)])).toEqual([["stock_sold", rs(130_612)]]);

    const days = await call<{ period: string; income: string; expenses: string; profit: string }>(id.owner, "select * from report_by_period($1, '2026-12-05', '2026-12-05', 'day')", [id.shop]);
    expect([n(days[0].income), n(days[0].expenses), n(days[0].profit)]).toEqual([rs(135_900), rs(130_612), rs(5_288)]);
  });

  it("the product report uses the exact cost of the stock that was sold (a loose sale counts as part of a bag)", async () => {
    const [row] = await call<Record<string, string>>(id.owner, "select * from report_products($1, '2026-12-01', '2026-12-31')", [id.shop]);
    expect([n(row.sales), n(row.est_cost), n(row.profit)]).toEqual([rs(135_900), rs(130_612), rs(5_288)]);
    expect(n(row.qty)).toBeCloseTo(12.1, 3);
  });

  it("4. losses: 2 kg spilled from the old loose stock costs 428.80; the shelf has 96 new bags, the system says 97: loss 11,020", async () => {
    await call(id.owner, "select adjust_stock(b => $1, p_batch => $2, p_qty => 0, p_loose => -2, p_reason => 'lost', p_date => '2026-12-08', p_note => 'spilled')", [id.shop, ex.oldBatch]);
    const counted = await call<{ qty_diff: string; loose_diff: string }>(id.owner, "select * from count_stock(b => $1, p_batch => $2, p_counted => 96, p_date => '2026-12-08')", [id.shop, ex.newBatch]);
    expect([n(counted[0].qty_diff), n(counted[0].loose_diff)]).toEqual([-1, 0]);

    const lost = await service<{ kind: string; value_cents: string }>("select kind, value_cents from stock_movements where kind in ('adjust', 'count') order by id");
    expect(lost.map((m) => [m.kind, n(m.value_cents)])).toEqual([["adjust", -42_880], ["count", -rs(11_020)]]);

    // Both are hidden costs: they lower the real profit.
    const s = await summary(id.owner, id.shop, "2026-12-01", "2026-12-31");
    expect(n(s.hidden_costs)).toBe(42_880 + rs(11_020));
    expect(n(s.real_profit)).toBe(rs(5_288) - 42_880 - rs(11_020));
    expect(n(s.gross_profit)).toBe(rs(5_288));
    const losses = await call<{ key: string; total: string; counts_as: string }>(id.owner, "select key, total, counts_as from report_by_category($1, '2026-12-01', '2026-12-31') where key = 'stock_losses'", [id.shop]);
    expect([n(losses[0].total), losses[0].counts_as]).toEqual([42_880 + rs(11_020), "hidden_cost"]);
  });

  it("3. the unsold 96 new bags and 43 kg of loose urea stay on the shelf as stock value 1,067,139.20", async () => {
    const [old, fresh] = await batchesOf(ex.urea);
    expect([n(old.qty_left), n(old.loose_left), n(fresh.qty_left), n(fresh.loose_left)]).toEqual([0, 43, 96, 0]);

    const onHand = await call<{ qty: string; loose: string; value_cents: string }>(id.owner, "select * from stock_on_hand($1, '2026-12-31')", [id.shop]);
    expect([n(onHand[0].qty), n(onHand[0].loose), n(onHand[0].value_cents)]).toEqual([96, 43, 106_713_920]);

    // The value worked out from the history equals the value from the batches.
    const [overview] = await call<{ qty: string; loose: string; value_cents: string; batches: number }>(id.owner, "select * from stock_overview($1)", [id.shop]);
    expect([n(overview.qty), n(overview.loose), n(overview.value_cents)]).toEqual([96, 43, 106_713_920]);
    expect(overview.batches).toBe(2);
  });

  it("5. supplier: bought 1,102,000, paid 800,000 after paying 200,000 on 10 Dec, owed 302,000, due 31 Dec", async () => {
    let [balance] = await call<Record<string, string>>(id.owner, "select * from supplier_balances($1)", [id.shop]);
    expect([n(balance.bought_cents), n(balance.paid_cents), n(balance.owed_cents)]).toEqual([rs(1_102_000), rs(600_000), rs(502_000)]);

    await call(id.owner, "select pay_supplier(b => $1, p_supplier => $2, p_amount => $3, p_date => '2026-12-10')", [id.shop, ex.supplier, rs(200_000)]);
    [balance] = await call<Record<string, string>>(id.owner, "select *, to_char(next_due, 'YYYY-MM-DD') due from supplier_balances($1)", [id.shop]);
    expect([n(balance.bought_cents), n(balance.paid_cents), n(balance.owed_cents), balance.due]).toEqual([rs(1_102_000), rs(800_000), rs(302_000), "2026-12-31"]);
    // Opening stock is never "bought": the old batch adds nothing to what is owed.

    // The payment is money out, not a profit cost.
    const s = await summary(id.owner, id.shop, "2026-12-10", "2026-12-10");
    expect(n(s.operating)).toBe(0);
    expect(n(s.entries)).toBe(1);
  });

  it("a supplier payment can be deleted like any entry, and the payment goes with it", async () => {
    const [payment] = await service<{ id: string; entry_id: string }>("select id, entry_id from supplier_payments where supplier_id = $1", [ex.supplier]);
    await call(id.owner, "delete from entries where id = $1", [payment.entry_id]);
    expect(await service("select 1 from supplier_payments where id = $1", [payment.id])).toHaveLength(0);
    const [balance] = await call<Record<string, string>>(id.owner, "select * from supplier_balances($1)", [id.shop]);
    expect(n(balance.owed_cents)).toBe(rs(502_000));
  });
});

// ===================================================================================
describe("who may do what", () => {
  let sugar = "";
  let sugarBatch = "";

  beforeAll(async () => {
    sugar = await newProduct(id.shop, "Sugar", { unit: "kg", price: rs(300) });
    sugarBatch = await stockIn(id.owner, id.shop, sugar, { qty: 10, cost: rs(250), price: rs(300), date: "2026-12-01", opening: true });
  });

  it("Staff and the Owner can sell; Viewer, a stranger and a guest cannot", async () => {
    await expect(sell(id.staff, id.shop, sugar, 1, { date: new Date().toISOString().slice(0, 10) })).resolves.toBeDefined();
    await expect(sell(id.viewer, id.shop, sugar, 1, { date: "2026-12-08" })).rejects.toThrow(/forbidden/);
    await expect(sell(id.stranger, id.shop, sugar, 1, { date: "2026-12-08" })).rejects.toThrow(/forbidden/);
    await expect(call(null, "select record_sale(b => $1, p_product => $2, p_qty => 1)", [id.shop, sugar])).rejects.toThrow();
  });

  it("Staff can sell only for today", async () => {
    await expect(sell(id.staff, id.shop, sugar, 1, { date: "2026-01-02" })).rejects.toThrow(/forbidden/);
  });

  it("Staff cannot do stock in until the owner switches it on", async () => {
    const attempt = () => stockIn(id.staff, id.shop, sugar, { qty: 1, cost: rs(250), price: rs(300), date: new Date().toISOString().slice(0, 10) });
    await expect(attempt()).rejects.toThrow(/forbidden/);
    await call(id.owner, "update businesses set stock_settings = '{\"staff_stock_in\": true}' where id = $1", [id.shop]);
    await expect(attempt()).resolves.toBeDefined();
    await call(id.owner, "update businesses set stock_settings = '{}' where id = $1", [id.shop]);
    await expect(attempt()).rejects.toThrow(/forbidden/);
  });

  it("Staff cannot adjust, count or correct; Viewer cannot change anything", async () => {
    const adjust = (user: string) => call(user, "select adjust_stock(b => $1, p_batch => $2, p_qty => -1, p_loose => 0, p_reason => 'lost')", [id.shop, sugarBatch]);
    await expect(adjust(id.staff)).rejects.toThrow(/forbidden/);
    await expect(adjust(id.viewer)).rejects.toThrow(/forbidden/);
    await expect(call(id.staff, "select count_stock(b => $1, p_batch => $2, p_counted => 1)", [id.shop, sugarBatch])).rejects.toThrow(/forbidden/);
    await expect(call(id.staff, "select correct_movement(b => $1, p_id => 1)", [id.shop])).rejects.toThrow(/forbidden/);
    await expect(call(id.staff, "select pay_supplier(b => $1, p_supplier => $2, p_amount => 100)", [id.shop, id.owner])).rejects.toThrow(/forbidden/);
    await expect(call(id.viewer, "select open_pack(b => $1, p_product => $2)", [id.shop, sugar])).rejects.toThrow(/forbidden/);
  });

  it("Staff read quantities and prices but never costs, batches or the stock value", async () => {
    const levels = await call<Record<string, unknown>>(id.staff, "select * from stock_levels($1)", [id.shop]);
    expect(levels.length).toBeGreaterThan(0);
    expect(Object.keys(levels[0]).sort()).toEqual(["loose", "loose_price_cents", "loose_unit", "low", "name", "next_expiry", "pack_size", "price_cents", "product_id", "qty", "unit"]);
    expect(await call(id.staff, "select * from stock_batches")).toHaveLength(0);
    expect(await call(id.staff, "select * from stock_overview($1)", [id.shop])).toHaveLength(0);
    expect(await call(id.staff, "select * from stock_on_hand($1)", [id.shop])).toHaveLength(0);
  });

  it("Staff see only their own movements from today; Owner and Viewer see them all", async () => {
    const mine = await call<{ created_by: string }>(id.staff, "select created_by from stock_movements");
    expect(mine.length).toBeGreaterThan(0);
    expect(new Set(mine.map((m) => m.created_by))).toEqual(new Set([id.staff]));
    const all = (await call<{ n: number }>(id.owner, "select count(*)::int n from stock_movements"))[0].n;
    expect(all).toBeGreaterThan(mine.length);
    expect((await call<{ n: number }>(id.viewer, "select count(*)::int n from stock_movements"))[0].n).toBe(all);
    expect((await call<{ n: number }>(id.viewer, "select count(*)::int n from stock_batches"))[0].n).toBeGreaterThan(0);
    expect(await call(id.stranger, "select * from stock_movements")).toHaveLength(0);
    expect(await call(id.stranger, "select * from stock_batches")).toHaveLength(0);
  });

  it("nobody writes to the stock tables directly", async () => {
    for (const user of [id.owner, id.staff, id.viewer]) {
      await expect(call(user, "insert into stock_batches (business_id, product_id, received_on, qty_in, qty_left, unit_cost_cents, price_cents, total_cost_cents) values ($1, $2, '2026-12-01', 1, 1, 1, 1, 1)", [id.shop, sugar])).rejects.toThrow();
      expect(await call(user, "update stock_batches set qty_left = 99 where id = $1 returning id", [sugarBatch])).toHaveLength(0);
      await expect(call(user, "insert into stock_movements (business_id, product_id, batch_id, kind, happened_on) values ($1, $2, $3, 'in', '2026-12-01')", [id.shop, sugar, sugarBatch])).rejects.toThrow();
      expect(await call(user, "delete from stock_movements returning id")).toHaveLength(0);
    }
  });

  it("only the owner manages suppliers; Staff and Viewer can see the names", async () => {
    const supplier = (await call<{ id: string }>(id.owner, "insert into suppliers (business_id, name) values ($1, 'Kamal') returning id", [id.shop]))[0].id;
    await expect(call(id.staff, "insert into suppliers (business_id, name) values ($1, 'Nimal')", [id.shop])).rejects.toThrow();
    expect(await call(id.staff, "update suppliers set name = 'X' where id = $1 returning id", [supplier])).toHaveLength(0);
    expect((await call<{ name: string }>(id.staff, "select name from suppliers where id = $1", [supplier]))[0].name).toBe("Kamal");
    expect(await call(id.stranger, "select * from suppliers")).toHaveLength(0);
    await expect(call(id.owner, "insert into suppliers (business_id, name) values ($1, 'KAMAL')", [id.shop])).rejects.toThrow();
  });
});

// ===================================================================================
describe("the switches and the plan", () => {
  it("the stock switch Off blocks every action; On brings it back", async () => {
    const product = await newProduct(id.shop, "Switch test", { price: 100 });
    await service("update feature_flags set status = 'off' where key = 'stock'");
    await expect(stockIn(id.owner, id.shop, product, { qty: 1, cost: 50, price: 100, date: "2026-12-01" })).rejects.toThrow(/feature_off/);
    await service("update feature_flags set status = 'on' where key = 'stock'");
    await expect(stockIn(id.owner, id.shop, product, { qty: 1, cost: 50, price: 100, date: "2026-12-01" })).resolves.toBeDefined();
  });

  it("a shop with Stock off in its settings (a salon) cannot use it", async () => {
    const product = await newProduct(id.salonShop, "Shampoo", { price: 100 });
    await expect(stockIn(id.owner, id.salonShop, product, { qty: 1, cost: 50, price: 100, date: "2026-12-01" })).rejects.toThrow(/stock_off/);
  });

  it("a shop whose owner is on the Free plan gets pro_required", async () => {
    const product = await newProduct(id.freeShop, "Urea", { price: 100 });
    await expect(stockIn(id.freeOwner, id.freeShop, product, { qty: 1, cost: 50, price: 100, date: "2026-12-01" })).rejects.toThrow(/pro_required/);
    expect(await call(id.freeOwner, "select * from stock_batches")).toHaveLength(0);
  });

  it("Open packs Off refuses opening a pack, and a loose sale does not open one by itself", async () => {
    const product = await newProduct(id.plainShop, "Rice", { unit: "bag", pack: 25, loose: "kg", loosePrice: 200, price: 4_000 });
    await stockIn(id.owner, id.plainShop, product, { qty: 3, cost: 3_000, price: 4_000, loosePrice: 200, date: "2026-12-01" });
    await expect(call(id.owner, "select open_pack(b => $1, p_product => $2)", [id.plainShop, product])).rejects.toThrow(/open_packs_off/);
    await expect(sell(id.owner, id.plainShop, product, 5, { loose: true, date: "2026-12-02" })).rejects.toThrow(/not_enough_stock/);
    // Turned on by the owner, the same sale opens a bag by itself.
    await call(id.owner, "update businesses set stock_settings = '{\"open_packs\": true}' where id = $1", [id.plainShop]);
    await expect(sell(id.owner, id.plainShop, product, 5, { loose: true, date: "2026-12-02" })).resolves.toBeDefined();
    await call(id.owner, "update businesses set stock_settings = '{}' where id = $1", [id.plainShop]);
  });
});

// ===================================================================================
describe("stock never goes below zero, and nothing is deleted", () => {
  let item = "";
  let batch = "";
  const today = () => new Date().toISOString().slice(0, 10);

  beforeAll(async () => {
    item = await newProduct(id.shop, "Fertilizer bag", { unit: "bag", price: 5_000 });
    batch = await stockIn(id.owner, id.shop, item, { qty: 10, cost: 4_000, price: 5_000, paid: 40_000, date: "2026-12-01" });
  });

  it("selling more than there is is refused and changes nothing", async () => {
    const entriesBefore = (await service<{ n: number }>("select count(*)::int n from entries where product_id = $1", [item]))[0].n;
    const movesBefore = (await service<{ n: number }>("select count(*)::int n from stock_movements where product_id = $1", [item]))[0].n;
    await expect(sell(id.owner, id.shop, item, 11, { date: "2026-12-02" })).rejects.toThrow(/not_enough_stock/);
    expect((await service<{ n: number }>("select count(*)::int n from entries where product_id = $1", [item]))[0].n).toBe(entriesBefore);
    expect((await service<{ n: number }>("select count(*)::int n from stock_movements where product_id = $1", [item]))[0].n).toBe(movesBefore);
    expect(n((await batchesOf(item))[0].qty_left)).toBe(10);
  });

  it("a sale with no price at all is refused", async () => {
    const free = await newProduct(id.shop, "No price", {});
    await call(id.owner, "select stock_in(b => $1, p_product => $2, p_qty => 5, p_unit_cost => 100, p_price => 0, p_date => '2026-12-01')", [id.shop, free]);
    await expect(sell(id.owner, id.shop, free, 1, { date: "2026-12-02" })).rejects.toThrow(/no_price/);
  });

  it("a price agreed with the customer is used instead of the batch price", async () => {
    const entry = await sell(id.owner, id.shop, item, 2, { date: "2026-12-02", price: 4_800 });
    expect(n((await service<{ amount_cents: string }>("select amount_cents from entries where id = $1", [entry]))[0].amount_cents)).toBe(9_600);
    await call(id.owner, "select undo_sale(b => $1, p_entry => $2)", [id.shop, entry]);
  });

  it("a sale cannot be deleted or changed except with Undo sale", async () => {
    const entry = await sell(id.owner, id.shop, item, 1, { date: "2026-12-02" });
    await expect(call(id.owner, "delete from entries where id = $1", [entry])).rejects.toThrow(/use_undo_sale/);
    await expect(service("delete from entries where id = $1", [entry])).rejects.toThrow(/use_undo_sale/);
    await expect(call(id.owner, "update entries set quantity = 3 where id = $1", [entry])).rejects.toThrow(/use_undo_sale/);
    await expect(call(id.owner, "update entries set product_id = null where id = $1", [entry])).rejects.toThrow(/use_undo_sale/);
    // A note or a date can still be fixed.
    await expect(call(id.owner, "update entries set note = 'cash' where id = $1 returning id", [entry])).resolves.toHaveLength(1);
  });

  it("the payment of a stock in cannot be deleted or changed; it is fixed with Correct", async () => {
    const [payment] = await service<{ id: string }>("select id from entries where stock_batch_id = $1", [batch]);
    await expect(call(id.owner, "delete from entries where id = $1", [payment.id])).rejects.toThrow(/use_stock_correction/);
    await expect(call(id.owner, "update entries set amount_cents = 1 where id = $1", [payment.id])).rejects.toThrow(/use_stock_correction/);
  });

  it("Undo sale puts the stock back, removes the money-in entry and keeps it in the entry history", async () => {
    const before = n((await batchesOf(item))[0].qty_left);
    const entry = await sell(id.owner, id.shop, item, 4, { date: "2026-12-03" });
    expect(n((await batchesOf(item))[0].qty_left)).toBe(before - 4);
    await call(id.owner, "select undo_sale(b => $1, p_entry => $2)", [id.shop, entry]);
    expect(n((await batchesOf(item))[0].qty_left)).toBe(before);
    expect(await service("select 1 from entries where id = $1", [entry])).toHaveLength(0);

    const history = await service<{ id: string; action: string }>("select id, action from entry_history where entry_id = $1", [entry]);
    expect(history.map((h) => h.action)).toContain("delete");
    // The history keeps both rows: the sale and its undo, so the report numbers net to nothing.
    const moves = await service<{ qty: string; corrects_id: string | null }>("select qty, corrects_id from stock_movements where kind = 'sale' and product_id = $1 and happened_on = '2026-12-03' order by id", [item]);
    expect(moves.map((m) => n(m.qty))).toEqual([-4, 4]);
    expect(moves[1].corrects_id).not.toBeNull();
    // A restore from the entry history would add money without stock: it is refused.
    await expect(call(id.owner, "select restore_entry_from_history($1)", [history.find((h) => h.action === "delete")!.id])).rejects.toThrow(/stock_entry_not_restorable/);
  });

  it("a sale can be undone only once, and Undo sale refuses an entry that is not a stock sale", async () => {
    const entry = await sell(id.owner, id.shop, item, 1, { date: "2026-12-03" });
    await call(id.owner, "select undo_sale(b => $1, p_entry => $2)", [id.shop, entry]);
    await expect(call(id.owner, "select undo_sale(b => $1, p_entry => $2)", [id.shop, entry])).rejects.toThrow(/entry_not_in_shop/);

    const plain = (await service<{ id: string }>("insert into entries (business_id, type, category, amount_cents, entry_date, created_by) values ($1, 'income', 'sales', 500, $2, $3) returning id", [id.shop, today(), id.staff]))[0].id;
    await expect(call(id.owner, "select undo_sale(b => $1, p_entry => $2)", [id.shop, plain])).rejects.toThrow(/not_a_stock_sale/);
    await expect(call(id.staff, "select undo_sale(b => $1, p_entry => $2)", [id.shop, plain])).rejects.toThrow(/not_a_stock_sale/);
    expect(await service("select 1 from entries where id = $1", [plain])).toHaveLength(1);
  });

  it("Staff can undo their own sale from today, and nobody else's", async () => {
    const mine = await sell(id.staff, id.shop, item, 1, { date: today() });
    const owners = await sell(id.owner, id.shop, item, 1, { date: today() });
    await expect(call(id.staff, "select undo_sale(b => $1, p_entry => $2)", [id.shop, owners])).rejects.toThrow(/forbidden/);
    await expect(call(id.viewer, "select undo_sale(b => $1, p_entry => $2)", [id.shop, mine])).rejects.toThrow(/forbidden/);
    await expect(call(id.staff, "select undo_sale(b => $1, p_entry => $2)", [id.shop, mine])).resolves.toBeDefined();
    await call(id.owner, "select undo_sale(b => $1, p_entry => $2)", [id.shop, owners]);
  });

  it("losses (damaged, expired, lost, own use, returned) cannot add stock; found can; a loss cannot take it below zero", async () => {
    const adjust = (qty: number, reason: string) => call(id.owner, "select adjust_stock(b => $1, p_batch => $2, p_qty => $3, p_loose => 0, p_reason => $4, p_date => '2026-12-04')", [id.shop, batch, qty, reason]);
    for (const reason of ["damaged", "expired", "lost", "own_use", "returned_to_supplier"]) {
      await expect(adjust(1, reason), reason).rejects.toThrow(/loss_must_reduce_stock/);
    }
    await expect(adjust(-1, "damaged")).resolves.toBeDefined();
    await expect(adjust(2, "found")).resolves.toBeDefined();
    await expect(adjust(-500, "lost")).rejects.toThrow(/not_enough_stock/);
    await expect(adjust(0, "lost")).rejects.toThrow(/qty_must_be_positive/);
    await expect(adjust(-1, "stolen")).rejects.toThrow(/bad_reason/);
  });

  it("a stock in can be corrected when none of it was sold: the batch is cancelled and the payment goes", async () => {
    const product = await newProduct(id.shop, "Corrected", { price: 100 });
    const cancelled = await stockIn(id.owner, id.shop, product, { qty: 5, cost: 60, price: 100, paid: 300, date: "2026-12-04" });
    const [move] = await service<{ id: string }>("select id from stock_movements where batch_id = $1 and kind = 'in'", [cancelled]);
    await call(id.owner, "select correct_movement(b => $1, p_id => $2)", [id.shop, move.id]);
    expect((await batchesOf(product))[0].cancelled).toBe(true);
    expect(n((await batchesOf(product))[0].qty_left)).toBe(0);
    expect(await service("select 1 from entries where stock_batch_id = $1", [cancelled])).toHaveLength(0);
    // The history keeps the row and its opposite; neither can be corrected again.
    const both = await service<{ id: string }>("select id from stock_movements where batch_id = $1 order by id", [cancelled]);
    expect(both).toHaveLength(2);
    for (const row of both) {
      await expect(call(id.owner, "select correct_movement(b => $1, p_id => $2)", [id.shop, row.id])).rejects.toThrow(/already_corrected/);
    }
    // A cancelled batch is not sold from and is not owed.
    await expect(sell(id.owner, id.shop, product, 1, { date: "2026-12-05" })).rejects.toThrow(/not_enough_stock/);
  });

  it("a stock in cannot be corrected once some of it was sold", async () => {
    const product = await newProduct(id.shop, "Part sold", { price: 100 });
    const part = await stockIn(id.owner, id.shop, product, { qty: 5, cost: 60, price: 100, paid: 300, date: "2026-12-04" });
    await sell(id.owner, id.shop, product, 1, { date: "2026-12-05" });
    const [move] = await service<{ id: string }>("select id from stock_movements where batch_id = $1 and kind = 'in'", [part]);
    await expect(call(id.owner, "select correct_movement(b => $1, p_id => $2)", [id.shop, move.id])).rejects.toThrow(/stock_already_used/);
    expect((await batchesOf(product))[0].cancelled).toBe(false);
  });

  it("a sale is not corrected with Correct, and a count or an adjust can be", async () => {
    const [sale] = await service<{ id: string }>("select id from stock_movements where kind = 'sale' and corrects_id is null order by id limit 1");
    await expect(call(id.owner, "select correct_movement(b => $1, p_id => $2)", [id.shop, sale.id])).rejects.toThrow(/use_undo_sale/);
    const [adjust] = await service<{ id: string }>("select id from stock_movements where kind = 'adjust' and batch_id = $1 order by id limit 1", [batch]);
    await expect(call(id.owner, "select correct_movement(b => $1, p_id => $2)", [id.shop, adjust.id])).resolves.toBeDefined();
  });

  it("another shop's batch or product cannot be used", async () => {
    await expect(call(id.owner, "select adjust_stock(b => $1, p_batch => $2, p_qty => -1, p_loose => 0, p_reason => 'lost')", [id.plainShop, batch])).rejects.toThrow(/batch_not_in_shop/);
    await expect(sell(id.owner, id.plainShop, item, 1, { date: "2026-12-05" })).rejects.toThrow(/product_not_in_shop/);
  });
});

// ===================================================================================
describe("expiry dates", () => {
  it("an expired batch is skipped when selling, unless it is chosen on purpose", async () => {
    const medicine = await newProduct(id.shop, "Medicine", { unit: "box", price: 1_000 });
    const expired = await stockIn(id.owner, id.shop, medicine, { qty: 2, cost: 500, price: 800, expiry: "2026-11-01", date: "2026-10-01" });
    const fresh = await stockIn(id.owner, id.shop, medicine, { qty: 2, cost: 600, price: 1_000, expiry: "2027-06-01", date: "2026-11-15" });

    const entry = await sell(id.owner, id.shop, medicine, 1, { date: "2026-12-08" });
    expect((await movementsOf(entry))[0].qty).toBe("-1.000");
    const [a, b] = await batchesOf(medicine);
    expect([a.id, n(a.qty_left), b.id, n(b.qty_left)]).toEqual([expired, 2, fresh, 1]);

    // Chosen on purpose (for example at a lower price), the expired batch can be sold.
    await expect(sell(id.owner, id.shop, medicine, 1, { date: "2026-12-08", batch: expired, price: 400 })).resolves.toBeDefined();
    // Selling past what the good batches hold is refused: the expired ones do not count.
    await expect(sell(id.owner, id.shop, medicine, 2, { date: "2026-12-08" })).rejects.toThrow(/not_enough_stock/);

    const alerts = await call<{ product: string; status: string }>(id.owner, "select product, status from expiring_batches($1, 30000)", [id.shop]);
    expect(alerts.find((x) => x.product === "Medicine")?.status).toBe("expired");
  });

  it("the expiry date is not kept when the shop has expiry dates switched off", async () => {
    const product = await newProduct(id.plainShop, "Pens", { price: 50 });
    const batch = await stockIn(id.owner, id.plainShop, product, { qty: 5, cost: 20, price: 50, expiry: "2027-01-01", date: "2026-12-01" });
    expect((await service<{ expiry_date: string | null }>("select expiry_date from stock_batches where id = $1", [batch]))[0].expiry_date).toBeNull();
  });
});

// ===================================================================================
describe("slow-moving stock, low stock and the Staff screen", () => {
  it("slow_moving lists stock that has not been sold for a while, with the money stuck", async () => {
    const product = await newProduct(id.shop, "Old stock", { price: 100 });
    await stockIn(id.owner, id.shop, product, { qty: 4, cost: 50, price: 100, date: "2020-01-01" });
    const rows = await call<{ name: string; value_cents: string }>(id.owner, "select name, value_cents from slow_moving($1, 60)", [id.shop]);
    expect(n(rows.find((r) => r.name === "Old stock")?.value_cents)).toBe(200);
  });

  it("the low flag is set at or under the product's low-stock level", async () => {
    const product = await newProduct(id.shop, "Low item", { price: 100, low: 3 });
    await stockIn(id.owner, id.shop, product, { qty: 3, cost: 50, price: 100, date: "2026-12-01" });
    const levels = await call<{ name: string; low: boolean }>(id.staff, "select name, low from stock_levels($1) where name = 'Low item'", [id.shop]);
    expect(levels[0].low).toBe(true);
  });
});

// ===================================================================================
describe("shops without stock keep their old numbers", () => {
  it("a salon's report is the same arithmetic as before migration 0017", async () => {
    await service(
      `insert into entries (business_id, type, category, amount_cents, entry_date, created_by) values
         ($1, 'income', 'service_income', 100000, '2026-12-02', $2),
         ($1, 'expense', 'rent', 10000, '2026-12-03', $2),
         ($1, 'expense', 'family_use', 5000, '2026-12-04', $2)`,
      [id.salonShop, id.owner],
    );
    const s = await summary(id.owner, id.salonShop, "2026-12-01", "2026-12-31");
    expect([n(s.sales), n(s.operating), n(s.hidden_costs), n(s.real_profit), n(s.entries), n(s.days_recorded)]).toEqual([100_000, 10_000, 5_000, 100_000 - 10_000 - 5_000, 3, 3]);
    expect(n(s.cost_of_sales)).toBe(0);
    const categories = await call<{ key: string }>(id.owner, "select key from report_by_category($1, '2026-12-01', '2026-12-31')", [id.salonShop]);
    expect(categories.some((c) => c.key === "stock_sold" || c.key === "stock_losses")).toBe(false);
    const period = await call<{ income: string; expenses: string }>(id.owner, "select * from report_by_period($1, '2026-12-01', '2026-12-31', 'month')", [id.salonShop]);
    expect([n(period[0].income), n(period[0].expenses)]).toEqual([100_000, 15_000]);
  });

  it("an ordinary 'stock' money-out entry in a shop without stock still counts as cost of sales", async () => {
    await service("insert into entries (business_id, type, category, amount_cents, entry_date, created_by) values ($1, 'expense', 'stock', 40000, '2026-12-05', $2)", [id.salonShop, id.owner]);
    const s = await summary(id.owner, id.salonShop, "2026-12-01", "2026-12-31");
    expect(n(s.cost_of_sales)).toBe(40_000);
  });

  it("Viewer reads the stock report numbers; Staff and strangers get nothing", async () => {
    expect(n((await summary(id.viewer, id.shop, "2026-12-01", "2026-12-31")).sales)).toBeGreaterThan(0);
    expect(await call(id.staff, "select * from report_summary($1, '2026-12-01', '2026-12-31')", [id.shop])).toHaveLength(0);
    expect(await call(id.stranger, "select * from report_summary($1, '2026-12-01', '2026-12-31')", [id.shop])).toHaveLength(0);
    expect(await call(id.staff, "select * from batch_profit($1, '2026-12-01', '2026-12-31')", [id.shop])).toHaveLength(0);
    expect(await call(id.staff, "select * from supplier_balances($1)", [id.shop])).not.toHaveLength(0);
  });
});

// ===================================================================================
describe("products", () => {
  it("accept the new units and a pack with a loose unit", async () => {
    for (const unit of ["bag", "sack", "can", "roll", "carton", "tray"]) {
      await expect(newProduct(id.shop, `Unit ${unit}`, { unit }), unit).resolves.toBeDefined();
    }
    await expect(newProduct(id.shop, "Unit crate", { unit: "crate" })).rejects.toThrow();
  });

  it("a pack size needs a loose unit and a loose unit needs a pack size", async () => {
    await expect(service("insert into products (business_id, name, cost_cents, price_cents, pack_size) values ($1, 'Half', 0, 0, 50)", [id.shop])).rejects.toThrow();
    await expect(service("insert into products (business_id, name, cost_cents, price_cents, loose_unit) values ($1, 'Half2', 0, 0, 'kg')", [id.shop])).rejects.toThrow();
    await expect(service("insert into products (business_id, name, cost_cents, price_cents, pack_size, loose_unit) values ($1, 'Zero', 0, 0, 0, 'kg')", [id.shop])).rejects.toThrow();
  });
});

// ===================================================================================
describe("deleting a whole shop", () => {
  it("is not blocked by its stock, history, suppliers and payments", async () => {
    const shop = await newShop(id.owner, "To delete", "agro");
    const product = await newProduct(shop, "Stuff", { unit: "bag", pack: 10, loose: "kg", loosePrice: 10, price: 100 });
    const supplier = (await call<{ id: string }>(id.owner, "insert into suppliers (business_id, name) values ($1, 'S') returning id", [shop]))[0].id;
    await stockIn(id.owner, shop, product, { qty: 5, cost: 50, price: 100, loosePrice: 10, supplier, paid: 100, date: "2026-12-01" });
    await sell(id.owner, shop, product, 3, { loose: true, date: "2026-12-02" });
    await call(id.owner, "select pay_supplier(b => $1, p_supplier => $2, p_amount => 50, p_date => '2026-12-03')", [shop, supplier]);

    await expect(call(id.owner, "delete from businesses where id = $1 returning id", [shop])).resolves.toHaveLength(1);
    for (const table of ["stock_batches", "stock_movements", "suppliers", "supplier_payments", "entries", "products"]) {
      expect(await service(`select 1 from ${table} where business_id = $1`, [shop]), table).toHaveLength(0);
    }
  });

  it("deleting a person who made stock changes in someone else's shop keeps the rows, without the link", async () => {
    const helper = await db.createUser("Helper");
    await service("insert into business_members (business_id, user_id, role) values ($1, $2, 'staff')", [id.shop, helper]);
    const product = await newProduct(id.shop, "Helper's sale", { price: 100 });
    await stockIn(id.owner, id.shop, product, { qty: 5, cost: 50, price: 100, date: "2026-12-01" });
    await sell(helper, id.shop, product, 1, { date: new Date().toISOString().slice(0, 10) });
    await service("delete from auth.users where id = $1", [helper]);
    const rows = await service<{ created_by: string | null }>("select created_by from stock_movements where product_id = $1 and kind = 'sale'", [product]);
    expect(rows).toHaveLength(1);
    expect(rows[0].created_by).toBeNull();
  });
});

// ===================================================================================
describe("Home and Summary: the cost of the stock sold and the stock lost, day by day (0018)", () => {
  let shop = "";
  let product = "";
  let batch = "";

  const costs = (user: string, shopId: string, d1 = "2026-12-01", d2 = "2026-12-31") =>
    call<{ day: string; cost_of_sales: string; losses: string }>(user, "select to_char(day, 'YYYY-MM-DD') as day, cost_of_sales, losses from stock_costs_by_day($1, $2, $3)", [shopId, d1, d2]);
  const rowsOf = (list: { day: string; cost_of_sales: string; losses: string }[]) => list.map((r) => [r.day, n(r.cost_of_sales), n(r.losses)]);

  beforeAll(async () => {
    shop = await newShop(id.owner, "Costs Shop", "agro");
    await service("insert into business_members (business_id, user_id, role) values ($1, $2, 'staff'), ($1, $3, 'viewer')", [shop, id.staff, id.viewer]);
    product = await newProduct(shop, "Rice", { unit: "bag", pack: 10, loose: "kg", loosePrice: rs(100), price: rs(900) });
    batch = await stockIn(id.owner, shop, product, { qty: 20, cost: rs(800), price: rs(900), loosePrice: rs(100), date: "2026-12-01" });
  });

  it("a shop with no stock history gets no rows, so its Home and Summary stay as they were", async () => {
    expect(await costs(id.owner, id.salonShop)).toEqual([]);
    expect(await costs(id.owner, shop)).toEqual([]);
  });

  it("the sales of one day are one row: what the sold goods cost, from the exact batch cost", async () => {
    await sell(id.owner, shop, product, 3, { date: "2026-12-02" });
    await sell(id.owner, shop, product, 2, { date: "2026-12-02" });
    expect(rowsOf(await costs(id.owner, shop))).toEqual([["2026-12-02", rs(4_000), 0]]);
  });

  it("an adjustment and a count are losses (a hidden cost), on the day they were made", async () => {
    await call(id.owner, "select adjust_stock(b => $1, p_batch => $2, p_qty => -1, p_loose => 0, p_reason => 'damaged', p_date => '2026-12-03')", [shop, batch]);
    await call(id.owner, "select * from count_stock(b => $1, p_batch => $2, p_counted => 12, p_date => '2026-12-04')", [shop, batch]);
    expect(rowsOf(await costs(id.owner, shop))).toEqual([
      ["2026-12-02", rs(4_000), 0],
      ["2026-12-03", 0, rs(800)],
      ["2026-12-04", 0, rs(1_600)],
    ]);
  });

  it("a sale that was undone cancels out and leaves no row", async () => {
    const entry = await sell(id.owner, shop, product, 1, { date: "2026-12-05" });
    expect((await costs(id.owner, shop)).map((r) => r.day)).toContain("2026-12-05");
    await call(id.owner, "select undo_sale(b => $1, p_entry => $2)", [shop, entry]);
    expect((await costs(id.owner, shop)).map((r) => r.day)).not.toContain("2026-12-05");
  });

  it("only the days asked for are returned", async () => {
    expect(rowsOf(await costs(id.owner, shop, "2026-12-03", "2026-12-04"))).toEqual([
      ["2026-12-03", 0, rs(800)],
      ["2026-12-04", 0, rs(1_600)],
    ]);
    expect(await costs(id.owner, shop, "2027-01-01", "2027-01-31")).toEqual([]);
  });

  it("the days add up to exactly what the report says (cost of sales 4,000, hidden costs 2,400)", async () => {
    const days = await costs(id.owner, shop);
    const s = await summary(id.owner, shop, "2026-12-01", "2026-12-31");
    expect(days.reduce((sum, r) => sum + n(r.cost_of_sales), 0)).toBe(n(s.cost_of_sales));
    expect(days.reduce((sum, r) => sum + n(r.losses), 0)).toBe(n(s.hidden_costs));
    expect([n(s.cost_of_sales), n(s.hidden_costs)]).toEqual([rs(4_000), rs(2_400)]);
  });

  it("the Viewer sees the same days; Staff and strangers get nothing", async () => {
    expect(await costs(id.viewer, shop)).toHaveLength(3);
    expect(await costs(id.staff, shop)).toEqual([]);
    expect(await costs(id.stranger, shop)).toEqual([]);
  });

  it("only signed-in people may ask", async () => {
    await expect(call(null, "select * from stock_costs_by_day($1, '2026-12-01', '2026-12-31')", [shop])).rejects.toThrow();
  });
});
