import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { TestDatabase } from "./helpers/test-database";

/**
 * Admin tools (migration 0020): user-list filters, the plan facts, plans ending
 * soon, feature usage, feature testers and "sign out everywhere". Admin and
 * Support get counts and masked contact details, never what a shop wrote.
 */

let db: TestDatabase;

const ids = { admin: "", support: "", free: "", paid: "", given: "", blocked: "" };

type ListRow = {
  user_id: string;
  email_masked: string | null;
  platform_role: string;
  status: string;
  tier: string;
  plan_ends_at: string | null;
  plan_gateway: string | null;
  total_count: number;
};

const list = (userId: string | null, filters: { query?: string | null; role?: string | null; status?: string | null; tier?: string | null } = {}) =>
  db.as(userId, async (s) => {
    const { rows } = await s.query<ListRow>(
      "select * from admin_find_users(p_query => $1, p_role => $2, p_status => $3, p_tier => $4)",
      [filters.query ?? null, filters.role ?? null, filters.status ?? null, filters.tier ?? null],
    );
    return rows;
  });

const idsOf = (rows: ListRow[]) => rows.map((row) => row.user_id).sort();

beforeAll(async () => {
  db = await TestDatabase.create();

  ids.admin = await db.createUser("Gehan Admin", { email: "gehan@example.com" });
  ids.support = await db.createUser("Helper Support", { email: "helper@example.com" });
  ids.free = await db.createUser("Kamala Perera", { email: "kamala@example.com" });
  ids.paid = await db.createUser("Sunil Silva", { email: "sunil@shop.lk" });
  ids.given = await db.createUser("Nimal Given", { email: "nimal@shop.lk" });
  ids.blocked = await db.createUser("Blocked Person", { email: "blocked@example.com" });

  await db.asService("update profiles set platform_role = 'admin' where id = $1", [ids.admin]);
  await db.asService("update profiles set platform_role = 'support' where id = $1", [ids.support]);
  await db.asService("update profiles set status = 'blocked' where id = $1", [ids.blocked]);

  // Sunil pays through Paddle (ends in 40 days); Nimal was given Pro by hand (ends in 5 days);
  // an old expired grant on Kamala must not count.
  const subscription = (user: string, gateway: string, status: string, endsInDays: number, externalId: string) =>
    db.asService(
      `insert into subscriptions (user_id, plan_code, gateway, gateway_subscription_id, status, currency, current_period_end)
       values ($1, 'pro_monthly', $2, $3, $4, 'USD', now() + make_interval(days => $5))`,
      [user, gateway, externalId, status, endsInDays],
    );
  await subscription(ids.paid, "paddle", "active", 40, "sub_paid_1");
  await subscription(ids.given, "manual", "active", 5, "grant_given_1");
  await subscription(ids.free, "manual", "active", -3, "grant_old_1");

  // Shops: Kamala has products and stock, Sunil has a supplier and a report.
  const shop = async (owner: string, name: string) =>
    (await db.asService<{ id: string }>("insert into businesses (owner_id, name, locale) values ($1, $2, 'en') returning id", [owner, name])).rows[0].id;
  const kamala = await shop(ids.free, "Kamala Stores");
  const sunil = await shop(ids.paid, "Sunil Traders");

  const product = (
    await db.asService<{ id: string }>(
      "insert into products (business_id, name, unit, price_cents, cost_cents) values ($1, 'Urea', 'bag', 1120000, 1072000) returning id",
      [kamala],
    )
  ).rows[0].id;
  await db.asService(
    `insert into stock_batches (business_id, product_id, received_on, qty_in, qty_left, unit_cost_cents, price_cents, total_cost_cents)
     values ($1, $2, current_date, 10, 10, 1072000, 1120000, 10720000)`,
    [kamala, product],
  );
  await db.asService("insert into suppliers (business_id, name) values ($1, 'Eppawala Traders')", [sunil]);
  await db.asService("insert into report_exports (business_id, kind, period_start, period_end, format, language, created_by) values ($1, 'monthly', current_date, current_date, 'pdf', 'en', $2)", [sunil, ids.paid]);

  // Two logins for Nimal, one for Sunil.
  for (const user of [ids.given, ids.given, ids.paid]) {
    await db.asService("insert into auth.sessions (id, user_id) values ($1, $2)", [randomUUID(), user]);
  }
}, 60_000);

afterAll(async () => {
  await db?.close();
});

describe("admin_find_users() filters", () => {
  it("still works with the three old arguments", async () => {
    const rows = await db.as(ids.admin, async (s) => (await s.query<ListRow>("select * from admin_find_users(null, 25, 0)")).rows);
    expect(rows).toHaveLength(6);
    expect(rows[0].total_count).toBe(6);
  });

  it("lists the team (Support and Admin) with role=team", async () => {
    expect(idsOf(await list(ids.admin, { role: "team" }))).toEqual([ids.admin, ids.support].sort());
  });

  it("filters by one role, status and plan", async () => {
    expect(idsOf(await list(ids.admin, { role: "support" }))).toEqual([ids.support]);
    expect(await list(ids.admin, { role: "user" })).toHaveLength(4);
    expect(idsOf(await list(ids.admin, { status: "blocked" }))).toEqual([ids.blocked]);
    expect(idsOf(await list(ids.admin, { tier: "pro" }))).toEqual([ids.given, ids.paid].sort());
    // Kamala's grant ended 3 days ago, so she is Free again.
    expect((await list(ids.admin, { tier: "free" })).map((row) => row.user_id)).toContain(ids.free);
    expect(await list(ids.admin, { tier: "business" })).toHaveLength(0);
  });

  it("combines filters, and with an exact search keeps only that person", async () => {
    expect(idsOf(await list(ids.admin, { tier: "pro", status: "active" }))).toEqual([ids.given, ids.paid].sort());
    expect(await list(ids.admin, { tier: "pro", status: "blocked" })).toHaveLength(0);
    expect(idsOf(await list(ids.admin, { query: "sunil@shop.lk", tier: "pro" }))).toEqual([ids.paid]);
    expect(await list(ids.admin, { query: "sunil@shop.lk", tier: "free" })).toHaveLength(0);
  });

  it("counts the matches for paging (total_count) after filtering", async () => {
    const rows = await list(ids.admin, { tier: "pro" });
    expect(rows.every((row) => row.total_count === 2)).toBe(true);
  });

  it("says when a plan ends and where it came from; contact stays masked", async () => {
    const rows = await list(ids.admin, { tier: "pro" });
    const given = rows.find((row) => row.user_id === ids.given)!;
    const paid = rows.find((row) => row.user_id === ids.paid)!;
    expect(given.plan_gateway).toBe("manual");
    expect(paid.plan_gateway).toBe("paddle");
    expect(new Date(given.plan_ends_at!).getTime()).toBeLessThan(new Date(paid.plan_ends_at!).getTime());
    expect(given.email_masked).toBe("n***@shop.lk");
    const free = (await list(ids.admin, { tier: "free" })).find((row) => row.user_id === ids.free)!;
    expect(free.plan_ends_at).toBeNull();
    expect(free.plan_gateway).toBeNull();
  });

  it("refuses a filter value it does not know", async () => {
    await expect(list(ids.admin, { role: "owner" })).rejects.toThrow(/invalid_filter/);
    await expect(list(ids.admin, { status: "gone" })).rejects.toThrow(/invalid_filter/);
    await expect(list(ids.admin, { tier: "gold" })).rejects.toThrow(/invalid_filter/);
  });

  it("lets Support use it, and refuses everyone else", async () => {
    expect(await list(ids.support, { role: "team" })).toHaveLength(2);
    await expect(list(ids.free)).rejects.toThrow(/forbidden/);
    await expect(list(ids.blocked)).rejects.toThrow(/forbidden/);
    await expect(list(null)).rejects.toThrow(/permission denied/);
  });
});

describe("admin_user_summary()", () => {
  const summary = (viewer: string, target: string) =>
    db.as(viewer, async (s) => (await s.query<{ r: Record<string, unknown> }>("select admin_user_summary($1) as r", [target])).rows[0].r);

  it("adds the plan end and source", async () => {
    expect(await summary(ids.admin, ids.given)).toMatchObject({ tier: "pro", plan_gateway: "manual", email_masked: "n***@shop.lk" });
    expect(await summary(ids.admin, ids.free)).toMatchObject({ tier: "free", plan_ends_at: null, plan_gateway: null });
  });

  it("still refuses an ordinary user", async () => {
    await expect(summary(ids.free, ids.paid)).rejects.toThrow(/forbidden/);
  });
});

describe("admin_plans_ending()", () => {
  const ending = (viewer: string | null, days?: number) =>
    db.as(viewer, async (s) => {
      const { rows } = await s.query<{ user_id: string; email_masked: string; tier: string; gateway: string }>(
        days === undefined ? "select * from admin_plans_ending()" : "select * from admin_plans_ending($1)",
        days === undefined ? [] : [days],
      );
      return rows;
    });

  it("lists only plans ending inside the window, soonest first, with masked contact", async () => {
    const soon = await ending(ids.admin, 14);
    expect(soon.map((row) => row.user_id)).toEqual([ids.given]);
    expect(soon[0]).toMatchObject({ email_masked: "n***@shop.lk", tier: "pro", gateway: "manual" });

    const later = await ending(ids.admin, 60);
    expect(later.map((row) => row.user_id)).toEqual([ids.given, ids.paid]);
  });

  it("uses 14 days when no number is given and never lists Free users", async () => {
    expect((await ending(ids.admin)).map((row) => row.user_id)).toEqual([ids.given]);
    expect((await ending(ids.admin, 365)).map((row) => row.user_id)).not.toContain(ids.free);
  });

  it("is for Admins only", async () => {
    await expect(ending(ids.support)).rejects.toThrow(/forbidden/);
    await expect(ending(ids.free)).rejects.toThrow(/forbidden/);
    await expect(ending(null)).rejects.toThrow(/permission denied/);
  });
});

describe("admin_feature_usage()", () => {
  const usage = (viewer: string | null) =>
    db.as(viewer, async (s) => (await s.query<{ r: Record<string, number> }>("select admin_feature_usage() as r")).rows[0].r);

  it("counts shops that use each part, and Pro users, nothing more", async () => {
    expect(await usage(ids.admin)).toEqual({
      shops_total: 2,
      shops_with_products: 1,
      shops_with_stock: 1,
      shops_with_suppliers: 1,
      shops_with_reports: 1,
      pro_users: 2,
      given_pro_users: 1,
    });
  });

  it("is for Admins only", async () => {
    await expect(usage(ids.support)).rejects.toThrow(/forbidden/);
    await expect(usage(ids.free)).rejects.toThrow(/forbidden/);
    await expect(usage(null)).rejects.toThrow(/permission denied/);
  });
});

describe("admin_feature_testers()", () => {
  const testers = (viewer: string | null, key: string) =>
    db.as(viewer, async (s) => (await s.query<{ user_id: string; email_masked: string; enabled: boolean }>("select * from admin_feature_testers($1)", [key])).rows);

  beforeAll(async () => {
    await db.asService("insert into feature_overrides (feature_key, user_id, enabled) values ('stock', $1, true), ('stock', $2, false)", [ids.free, ids.paid]);
  });

  it("lists the testers of one switch with masked contact", async () => {
    const rows = await testers(ids.admin, "stock");
    expect(rows).toHaveLength(2);
    expect(rows.find((row) => row.user_id === ids.free)).toMatchObject({ email_masked: "k***@example.com", enabled: true });
    expect(rows.find((row) => row.user_id === ids.paid)).toMatchObject({ enabled: false });
    expect(await testers(ids.admin, "stock_reports")).toHaveLength(0);
  });

  it("is for Admins only", async () => {
    await expect(testers(ids.support, "stock")).rejects.toThrow(/forbidden/);
    await expect(testers(ids.free, "stock")).rejects.toThrow(/forbidden/);
    await expect(testers(null, "stock")).rejects.toThrow(/permission denied/);
  });
});

describe("admin_sign_out_user()", () => {
  const sessionsOf = async (user: string) =>
    (await db.asService<{ n: number }>("select count(*)::int as n from auth.sessions where user_id = $1", [user])).rows[0].n;

  it("cannot be called with a normal login, not even an Admin's", async () => {
    for (const who of [ids.admin, ids.support, ids.free, null] as const) {
      await expect(db.as(who, (s) => s.query("select admin_sign_out_user($1)", [ids.given]))).rejects.toThrow(/permission denied/);
    }
    expect(await sessionsOf(ids.given)).toBe(2);
  });

  it("removes only that user's logins and says how many", async () => {
    const { rows } = await db.asService<{ n: number }>("select admin_sign_out_user($1) as n", [ids.given]);
    expect(rows[0].n).toBe(2);
    expect(await sessionsOf(ids.given)).toBe(0);
    expect(await sessionsOf(ids.paid)).toBe(1);
  });

  it("returns 0 for a user with no logins", async () => {
    const { rows } = await db.asService<{ n: number }>("select admin_sign_out_user($1) as n", [ids.given]);
    expect(rows[0].n).toBe(0);
  });
});

describe("helper functions", () => {
  it("are not reachable by a normal login", async () => {
    await expect(db.as(ids.admin, (s) => s.query("select mask_email('a@b.c')"))).rejects.toThrow(/permission denied/);
    await expect(db.as(ids.admin, (s) => s.query("select * from current_plan($1)", [ids.paid]))).rejects.toThrow(/permission denied/);
  });
});
