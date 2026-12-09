import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import type { Database } from "@/lib/supabase/types";
import { AdminQueryError, AdminRepository } from "./admin-repository";

type Answer = { data?: unknown; error?: { message: string } | null; count?: number | null };

/** A fake Supabase client: `rpc` and table queries answer with `answer`, and every call is remembered. */
function fakeDb(answer: Answer | ((call: number) => Answer) = { data: [] }) {
  const calls: { method: string; args: unknown[] }[] = [];
  let number = 0;
  const next = () => {
    const value = typeof answer === "function" ? answer(++number) : answer;
    return { data: null, error: null, count: null, ...value };
  };

  const chain: Record<string, unknown> = { then: (resolve: (v: unknown) => unknown) => Promise.resolve(next()).then(resolve) };
  for (const method of ["select", "eq", "order", "range", "update", "upsert"]) {
    chain[method] = (...args: unknown[]) => {
      calls.push({ method, args });
      return chain;
    };
  }
  const db = {
    rpc: async (name: string, args?: unknown) => {
      calls.push({ method: `rpc:${name}`, args: [args] });
      return next();
    },
    from: (table: string) => {
      calls.push({ method: "from", args: [table] });
      return chain;
    },
  } as unknown as SupabaseClient<Database>;
  return { db, calls };
}

describe("AdminRepository.stats", () => {
  it("renames the database keys and keeps the language split", async () => {
    const { db } = fakeDb({
      data: {
        users_total: 12, signups_today: 2, signups_7d: 5, signups_30d: 9, weekly_active: 4,
        entries_today: 30, businesses_total: 11, pro_businesses: 1, blocked_users: 0, feedback_new: 3,
        language_split: { en: 4, si: 7 },
      },
    });
    expect(await new AdminRepository(db).stats()).toEqual({
      usersTotal: 12, signupsToday: 2, signups7d: 5, signups30d: 9, weeklyActive: 4,
      entriesToday: 30, businessesTotal: 11, proBusinesses: 1, blockedUsers: 0, feedbackNew: 3,
      languageSplit: { en: 4, si: 7 },
    });
  });

  it("refuses an answer that does not have the expected shape, and reports 'forbidden'", async () => {
    await expect(new AdminRepository(fakeDb({ data: { users_total: "many" } }).db).stats()).rejects.toThrow();
    await expect(new AdminRepository(fakeDb({ error: { message: "forbidden" } }).db).stats()).rejects.toBeInstanceOf(AdminQueryError);
  });
});

describe("AdminRepository.listUsers", () => {
  const row = (id: string, total: number) => ({
    user_id: id, email_masked: "k***@example.com", phone_masked: null, created_at: "2026-11-01T00:00:00Z",
    last_active_at: null, platform_role: "user", status: "active", tier: "free", shops_count: 1, entries_count: 3, total_count: total,
  });

  it("maps the masked rows and takes the total from the first one", async () => {
    const { db, calls } = fakeDb({ data: [row("a", 41), row("b", 41)] });
    const page = await new AdminRepository(db).listUsers({ search: "k@example.com", page: 2, pageSize: 25 });

    expect(page.total).toBe(41);
    expect(page.users[0]).toMatchObject({ id: "a", emailMasked: "k***@example.com", tier: "free", shopsCount: 1, entriesCount: 3 });
    expect(page.users[0]).not.toHaveProperty("email");
    expect(page.users[0]).not.toHaveProperty("fullName");
    expect(calls[0]).toEqual({ method: "rpc:admin_find_users", args: [{ p_query: "k@example.com", p_limit: 25, p_offset: 25 }] });
  });

  it("has a total of 0 for an empty page", async () => {
    expect((await new AdminRepository(fakeDb({ data: [] }).db).listUsers()).total).toBe(0);
  });
});

describe("AdminRepository.userSummary", () => {
  it("maps one user: masked contact, support-access status and counts", async () => {
    const { db, calls } = fakeDb({
      data: {
        id: "u1", email_masked: "k***@example.com", phone_masked: "+947 *** **67", created_at: "2026-11-01T00:00:00Z",
        last_active_at: null, platform_role: "user", status: "active", tier: "pro", support_access_until: null,
        support_access_on: false, shops_count: 1, memberships_count: 2, entries_count: 142,
      },
    });
    const summary = await new AdminRepository(db).userSummary("u1");
    expect(summary).toMatchObject({
      id: "u1", emailMasked: "k***@example.com", phoneMasked: "+947 *** **67", tier: "pro",
      supportAccessOn: false, shopsCount: 1, membershipsCount: 2, entriesCount: 142,
    });
    expect(summary?.supportAccessUntil).toBeNull();
    expect(calls[0]).toEqual({ method: "rpc:admin_user_summary", args: [{ p_user_id: "u1" }] });
  });

  it("is null for an unknown user", async () => {
    expect(await new AdminRepository(fakeDb({ data: null }).db).userSummary("x")).toBeNull();
  });
});

describe("AdminRepository feedback, audit and settings", () => {
  it("lists one page of feedback, filtered by status, with the total", async () => {
    const { db, calls } = fakeDb({
      count: 3,
      data: [{ id: "f1", user_id: null, message: "Hello", contact: "0771234567", page: "/ta", status: "in_progress", created_at: "2026-11-02T00:00:00Z" }],
    });
    const result = await new AdminRepository(db).listFeedback({ status: "in_progress", page: 2, pageSize: 10 });
    expect(result.total).toBe(3);
    expect(result.rows[0]).toMatchObject({ id: "f1", status: "in_progress", contact: "0771234567" });
    expect(calls).toContainEqual({ method: "eq", args: ["status", "in_progress"] });
    expect(calls).toContainEqual({ method: "range", args: [10, 19] });
  });

  it("treats an unknown stored status as new", async () => {
    const { db } = fakeDb({ data: [{ id: "f1", user_id: null, message: "x", contact: null, page: null, status: "weird", created_at: "2026-11-02T00:00:00Z" }] });
    expect((await new AdminRepository(db).listFeedback()).rows[0].status).toBe("new");
  });

  it("says whether a feedback status really changed", async () => {
    expect(await new AdminRepository(fakeDb({ data: [{ id: "f1" }] }).db).updateFeedbackStatus("f1", "done")).toBe(true);
    expect(await new AdminRepository(fakeDb({ data: [] }).db).updateFeedbackStatus("f1", "done")).toBe(false);
  });

  it("lists the audit log newest first, filtered by action and user", async () => {
    const { db, calls } = fakeDb({
      count: 1,
      data: [{ id: 7, actor_id: "a1", action: "user.block", target_user_id: "u1", details: { email: "k@example.com" }, created_at: "2026-11-02T00:00:00Z" }],
    });
    const result = await new AdminRepository(db).listAudit({ action: "user.block", targetUserId: "u1" });
    expect(result.rows[0]).toMatchObject({ id: 7, action: "user.block", details: { email: "k@example.com" } });
    expect(calls).toContainEqual({ method: "eq", args: ["action", "user.block"] });
    expect(calls).toContainEqual({ method: "eq", args: ["target_user_id", "u1"] });
    expect(calls).toContainEqual({ method: "order", args: ["id", { ascending: false }] });
  });

  it("reads the settings with defaults for what is missing", async () => {
    const { db } = fakeDb({ data: [{ key: "maintenance", value: { on: true } }] });
    const settings = await new AdminRepository(db).settings();
    expect(settings.maintenance).toEqual({ on: true });
    expect(settings.pro_limits).toEqual({ staff: 3, viewers: 2 });
  });

  it("refuses to pretend a setting was saved when no row changed (not an Admin)", async () => {
    await expect(new AdminRepository(fakeDb({ data: [] }).db).saveSetting("maintenance", { on: true }, "a1")).rejects.toThrow(AdminQueryError);
    await expect(new AdminRepository(fakeDb({ data: [{ key: "maintenance" }] }).db).saveSetting("maintenance", { on: true }, "a1")).resolves.toBeUndefined();
  });
});

describe("AdminRepository user filters and plan facts", () => {
  const row = {
    user_id: "a", email_masked: "k***@example.com", phone_masked: null, created_at: "2026-11-01T00:00:00Z", last_active_at: null,
    platform_role: "support", status: "active", tier: "pro", plan_ends_at: "2027-01-06T00:00:00Z", plan_gateway: "manual",
    shops_count: 1, entries_count: 3, total_count: 1,
  };

  it("sends only the filters that are set", async () => {
    const { db, calls } = fakeDb({ data: [row] });
    await new AdminRepository(db).listUsers({ role: "team", plan: "pro" });
    expect(calls[0].args[0]).toEqual({ p_query: "", p_limit: 25, p_offset: 0, p_role: "team", p_tier: "pro" });
  });

  it("maps when a plan ends and where it came from", async () => {
    const page = await new AdminRepository(fakeDb({ data: [row] }).db).listUsers();
    expect(page.users[0]).toMatchObject({ tier: "pro", planEndsAt: "2027-01-06T00:00:00Z", planGateway: "manual", platformRole: "support" });
  });

  it("copes with a database that does not send the plan facts yet", async () => {
    const old = Object.fromEntries(Object.entries(row).filter(([key]) => key !== "plan_ends_at" && key !== "plan_gateway"));
    const page = await new AdminRepository(fakeDb({ data: [old] }).db).listUsers();
    expect(page.users[0]).toMatchObject({ planEndsAt: null, planGateway: null });
  });

  it("maps the plan facts of one user", async () => {
    const { db } = fakeDb({
      data: {
        id: "u1", email_masked: null, phone_masked: null, created_at: "2026-11-01T00:00:00Z", last_active_at: null, platform_role: "user",
        status: "active", tier: "pro", plan_ends_at: "2027-01-06T00:00:00Z", plan_gateway: "manual", support_access_until: null,
        support_access_on: false, shops_count: 1, memberships_count: 0, entries_count: 0,
      },
    });
    expect(await new AdminRepository(db).userSummary("u1")).toMatchObject({ planEndsAt: "2027-01-06T00:00:00Z", planGateway: "manual" });
  });
});

describe("AdminRepository plans ending, feature use and testers", () => {
  it("lists the plans that end soon", async () => {
    const { db, calls } = fakeDb({ data: [{ user_id: "u1", email_masked: "n***@shop.lk", tier: "pro", gateway: "manual", status: "active", ends_at: "2026-12-14T00:00:00Z" }] });
    expect(await new AdminRepository(db).plansEnding(7)).toEqual([
      { userId: "u1", emailMasked: "n***@shop.lk", tier: "pro", gateway: "manual", status: "active", endsAt: "2026-12-14T00:00:00Z" },
    ]);
    expect(calls[0]).toEqual({ method: "rpc:admin_plans_ending", args: [{ p_days: 7 }] });
  });

  it("reads the feature use as counts", async () => {
    const { db } = fakeDb({
      data: { shops_total: 10, shops_with_products: 6, shops_with_stock: 2, shops_with_suppliers: 1, shops_with_reports: 3, pro_users: 4, given_pro_users: 1 },
    });
    expect(await new AdminRepository(db).featureUsage()).toEqual({
      shopsTotal: 10, shopsWithProducts: 6, shopsWithStock: 2, shopsWithSuppliers: 1, shopsWithReports: 3, proUsers: 4, givenProUsers: 1,
    });
    await expect(new AdminRepository(fakeDb({ data: { shops_total: "ten" } }).db).featureUsage()).rejects.toThrow();
  });

  it("lists the testers of one switch", async () => {
    const { db, calls } = fakeDb({ data: [{ user_id: "u1", email_masked: "k***@example.com", enabled: true }] });
    expect(await new AdminRepository(db).featureTesters("stock")).toEqual([{ userId: "u1", emailMasked: "k***@example.com", enabled: true }]);
    expect(calls[0]).toEqual({ method: "rpc:admin_feature_testers", args: [{ p_key: "stock" }] });
  });

  it("turns every database refusal into an AdminQueryError", async () => {
    const failing = () => new AdminRepository(fakeDb({ error: { message: "forbidden" } }).db);
    await expect(failing().plansEnding()).rejects.toBeInstanceOf(AdminQueryError);
    await expect(failing().featureUsage()).rejects.toBeInstanceOf(AdminQueryError);
    await expect(failing().featureTesters("stock")).rejects.toBeInstanceOf(AdminQueryError);
  });
});

describe("AdminRepository.supportView", () => {
  const view = {
    profile: { id: "u1", full_name: "Kamala Perera", avatar_url: null, created_at: "2026-11-01T00:00:00Z", last_active_at: null, support_access_until: "2026-12-16T00:00:00Z" },
    email: "kamala@example.com",
    phone: null,
    shops: [{ id: "s1", name: "Kamala Stores", currency: "LKR", business_type: "agro" }],
  };

  it("returns what the user allowed to be seen", async () => {
    const { db, calls } = fakeDb({ data: view });
    expect(await new AdminRepository(db).supportView("u1")).toEqual({
      fullName: "Kamala Perera",
      email: "kamala@example.com",
      phone: null,
      joinedAt: "2026-11-01T00:00:00Z",
      lastActiveAt: null,
      supportAccessUntil: "2026-12-16T00:00:00Z",
      shops: [{ id: "s1", name: "Kamala Stores", currency: "LKR", businessType: "agro" }],
    });
    expect(calls[0]).toEqual({ method: "rpc:admin_view_user", args: [{ target: "u1" }] });
  });

  it("copes with a user who has no shop yet", async () => {
    const { db } = fakeDb({ data: { ...view, shops: null } });
    expect((await new AdminRepository(db).supportView("u1"))?.shops).toEqual([]);
  });

  it("is null when the user has not allowed it, and an error for any other refusal", async () => {
    expect(await new AdminRepository(fakeDb({ error: { message: "no_permission" } }).db).supportView("u1")).toBeNull();
    await expect(new AdminRepository(fakeDb({ error: { message: "forbidden" } }).db).supportView("u1")).rejects.toBeInstanceOf(AdminQueryError);
  });
});
