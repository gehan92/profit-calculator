import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import type { Database } from "@/lib/supabase/types";
import { AdminUserService } from "./admin-user-service";

type Role = "user" | "support" | "admin";
interface Profile {
  id: string;
  full_name: string | null;
  platform_role: Role;
  status: "active" | "blocked";
}
interface Sub {
  id: string;
  user_id: string;
  gateway: string;
  status: string;
  current_period_end: string | null;
}

interface FakeOptions {
  profiles?: Profile[];
  subs?: Sub[];
  emails?: Record<string, string | null>;
  signOutCount?: number;
  signOutFails?: boolean;
  writeFails?: boolean;
  auditFails?: boolean;
}

/** A fake secret-key client for the plan, role and sign-out actions. It keeps the rows in memory. */
function fakeAdmin(options: FakeOptions = {}) {
  const profiles: Profile[] = options.profiles ?? [
    { id: "user-1", full_name: "Kamala", platform_role: "user", status: "active" },
    { id: "support-1", full_name: "Helper", platform_role: "support", status: "active" },
    { id: "admin-1", full_name: "Me", platform_role: "admin", status: "active" },
    { id: "admin-2", full_name: "Other", platform_role: "admin", status: "active" },
    { id: "blocked-1", full_name: "Blocked", platform_role: "user", status: "blocked" },
  ];
  const subs: Sub[] = options.subs ?? [];
  const emails = options.emails ?? {
    "user-1": "kamala@example.com",
    "support-1": "helper@example.com",
    "admin-1": "me@example.com",
    "admin-2": "other@example.com",
    "blocked-1": "blocked@example.com",
  };
  const audit: Record<string, unknown>[] = [];
  const rpcCalls: { name: string; args: unknown }[] = [];

  const db = {
    from: (table: string) => {
      if (table === "audit_log") {
        return {
          insert: async (row: Record<string, unknown>) => {
            if (options.auditFails) return { error: { message: "boom" } };
            audit.push(row);
            return { error: null };
          },
        };
      }

      if (table === "profiles") {
        return {
          select: (_columns: string, head?: { count?: string; head?: boolean }) => {
            if (head?.head) {
              // "How many active Admins besides this one": .eq().eq().neq() ends the chain.
              const filters: Array<[string, string, unknown]> = [];
              const chain = {
                eq: (column: string, value: unknown) => (filters.push(["eq", column, value]), chain),
                neq: (column: string, value: unknown) => (filters.push(["neq", column, value]), chain),
                then: (resolve: (value: { count: number; error: null }) => void) => {
                  const matching = profiles.filter((p) =>
                    filters.every(([op, column, value]) => (op === "eq") === ((p as unknown as Record<string, unknown>)[column] === value)),
                  );
                  resolve({ count: matching.length, error: null });
                },
              };
              return chain;
            }
            return { eq: (_c: string, id: string) => ({ maybeSingle: async () => ({ data: profiles.find((p) => p.id === id) ?? null }) }) };
          },
          update: (values: Partial<Profile>) => ({
            eq: (_c: string, id: string) => ({
              select: async () => {
                if (options.writeFails) return { data: null, error: { message: "boom" } };
                const row = profiles.find((p) => p.id === id);
                if (!row) return { data: [], error: null };
                Object.assign(row, values);
                return { data: [{ id }], error: null };
              },
            }),
          }),
        };
      }

      if (table === "subscriptions") {
        return {
          select: () => ({
            eq: (_c: string, userId: string) => ({
              in: async (_s: string, statuses: string[]) => ({
                data: subs.filter((sub) => sub.user_id === userId && statuses.includes(sub.status)),
                error: null,
              }),
            }),
          }),
          insert: (row: Record<string, unknown>) => ({
            select: async () => {
              if (options.writeFails) return { data: null, error: { message: "boom" } };
              subs.push({ id: `new-${subs.length}`, ...row } as unknown as Sub);
              return { data: [{ id: `new-${subs.length - 1}` }], error: null };
            },
          }),
          update: (values: Partial<Sub>) => {
            const filters: Array<[string, unknown]> = [];
            const chain = {
              eq: (column: string, value: unknown) => (filters.push([column, value]), chain),
              select: async () => {
                if (options.writeFails) return { data: null, error: { message: "boom" } };
                const hit = subs.filter((sub) => filters.every(([column, value]) => (sub as unknown as Record<string, unknown>)[column] === value));
                for (const sub of hit) Object.assign(sub, values);
                return { data: hit.map((sub) => ({ id: sub.id })), error: null };
              },
            };
            return chain;
          },
        };
      }
      throw new Error(`unexpected table ${table}`);
    },
    rpc: async (name: string, args: unknown) => {
      rpcCalls.push({ name, args });
      if (options.signOutFails) return { data: null, error: { message: "boom" } };
      return { data: options.signOutCount ?? 2, error: null };
    },
    auth: { admin: { getUserById: async (id: string) => ({ data: { user: emails[id] === undefined ? null : { email: emails[id] } } }) } },
  } as unknown as SupabaseClient<Database>;

  return { db, profiles, subs, audit, rpcCalls };
}

const actor = { id: "admin-1", email: "me@example.com" };
const now = new Date("2026-12-09T10:00:00Z");

describe("AdminUserService.grantPro", () => {
  it("gives Pro as a manual subscription that ends on its date, and logs why", async () => {
    const { db, subs, audit } = fakeAdmin();
    const result = await new AdminUserService(db, actor).grantPro("user-1", { months: 3, reason: "Beta tester" }, now);

    expect(result).toEqual({ ok: true, auditSaved: true, endsAt: "2027-03-09T10:00:00.000Z", extended: false });
    expect(subs).toHaveLength(1);
    expect(subs[0]).toMatchObject({
      user_id: "user-1",
      plan_code: "pro_monthly",
      gateway: "manual",
      status: "active",
      amount_cents: 0,
      current_period_end: "2027-03-09T10:00:00.000Z",
    });
    expect(String((subs[0] as unknown as Record<string, unknown>).gateway_subscription_id)).toMatch(/^grant_[0-9a-f-]{36}$/);
    expect(audit).toHaveLength(1);
    expect(audit[0]).toMatchObject({
      actor_id: "admin-1",
      action: "user.grant_pro",
      target_user_id: "user-1",
      details: { actor_email: "me@example.com", email: "k***@example.com", months: 3, reason: "Beta tester", extended: false },
    });
  });

  it("adds to a grant that is still running instead of making a second one", async () => {
    const { db, subs } = fakeAdmin({
      subs: [{ id: "s1", user_id: "user-1", gateway: "manual", status: "active", current_period_end: "2027-01-06T00:00:00.000Z" }],
    });
    const result = await new AdminUserService(db, actor).grantPro("user-1", { months: 1, reason: "Thank you" }, now);

    expect(result).toMatchObject({ ok: true, endsAt: "2027-02-06T00:00:00.000Z", extended: true });
    expect(subs).toHaveLength(1);
    expect(subs[0].current_period_end).toBe("2027-02-06T00:00:00.000Z");
  });

  it("starts again from now when the last grant already ended", async () => {
    const { db, subs } = fakeAdmin({
      subs: [{ id: "s1", user_id: "user-1", gateway: "manual", status: "active", current_period_end: "2026-11-01T00:00:00.000Z" }],
    });
    const result = await new AdminUserService(db, actor).grantPro("user-1", { months: 1, reason: "Again" }, now);

    expect(result).toMatchObject({ ok: true, endsAt: "2027-01-09T10:00:00.000Z", extended: false });
    expect(subs).toHaveLength(2);
  });

  it("refuses a user who already pays, has a free trial, or has a Pro with no end date", async () => {
    for (const sub of [
      { gateway: "paddle", status: "active", current_period_end: "2027-02-01T00:00:00.000Z" },
      { gateway: "payhere", status: "past_due", current_period_end: "2027-02-01T00:00:00.000Z" },
      { gateway: "manual", status: "trialing", current_period_end: "2026-12-20T00:00:00.000Z" },
      { gateway: "manual", status: "active", current_period_end: null },
    ]) {
      const { db, subs, audit } = fakeAdmin({ subs: [{ id: "s1", user_id: "user-1", ...sub }] });
      const result = await new AdminUserService(db, actor).grantPro("user-1", { months: 1, reason: "Gift" }, now);
      expect(result).toEqual({ ok: false, error: "alreadyPro" });
      expect(subs).toHaveLength(1);
      expect(audit).toHaveLength(0);
    }
  });

  it("ignores a paid plan that already ended", async () => {
    const { db } = fakeAdmin({ subs: [{ id: "s1", user_id: "user-1", gateway: "paddle", status: "active", current_period_end: "2026-11-01T00:00:00.000Z" }] });
    expect(await new AdminUserService(db, actor).grantPro("user-1", { months: 1, reason: "Gift" }, now)).toMatchObject({ ok: true });
  });

  it("says when the user is gone or the write fails, and writes no audit row", async () => {
    const gone = fakeAdmin();
    expect(await new AdminUserService(gone.db, actor).grantPro("nobody", { months: 1, reason: "Gift" }, now)).toEqual({ ok: false, error: "notFound" });

    const broken = fakeAdmin({ writeFails: true });
    expect(await new AdminUserService(broken.db, actor).grantPro("user-1", { months: 1, reason: "Gift" }, now)).toEqual({ ok: false, error: "failed" });
    expect(broken.audit).toHaveLength(0);
  });

  it("still succeeds when only the audit row could not be saved", async () => {
    const { db } = fakeAdmin({ auditFails: true });
    expect(await new AdminUserService(db, actor).grantPro("user-1", { months: 1, reason: "Gift" }, now)).toMatchObject({ ok: true, auditSaved: false });
  });
});

describe("AdminUserService.removeGivenPro", () => {
  it("ends a given Pro now and logs the reason", async () => {
    const { db, subs, audit } = fakeAdmin({
      subs: [{ id: "s1", user_id: "user-1", gateway: "manual", status: "active", current_period_end: "2027-01-06T00:00:00.000Z" }],
    });
    const result = await new AdminUserService(db, actor).removeGivenPro("user-1", "Trial over", now);

    expect(result).toEqual({ ok: true, auditSaved: true });
    expect(subs[0]).toMatchObject({ status: "cancelled", current_period_end: "2026-12-09T10:00:00.000Z" });
    expect(audit[0]).toMatchObject({ action: "user.remove_pro", details: { reason: "Trial over", email: "k***@example.com" } });
  });

  it("never touches a paid subscription", async () => {
    const { db, subs } = fakeAdmin({ subs: [{ id: "s1", user_id: "user-1", gateway: "paddle", status: "active", current_period_end: "2027-02-01T00:00:00.000Z" }] });
    expect(await new AdminUserService(db, actor).removeGivenPro("user-1", "x", now)).toEqual({ ok: false, error: "notGiven" });
    expect(subs[0].status).toBe("active");
  });

  it("says when there is nothing to remove", async () => {
    const { db, audit } = fakeAdmin();
    expect(await new AdminUserService(db, actor).removeGivenPro("user-1", "x", now)).toEqual({ ok: false, error: "notGiven" });
    expect(audit).toHaveLength(0);
  });
});

describe("AdminUserService.setPlatformRole", () => {
  it("makes a user Support without asking for the email, and logs from and to", async () => {
    const { db, profiles, audit } = fakeAdmin();
    const result = await new AdminUserService(db, actor).setPlatformRole("user-1", "support", null);

    expect(result).toEqual({ ok: true, auditSaved: true });
    expect(profiles.find((p) => p.id === "user-1")?.platform_role).toBe("support");
    expect(audit[0]).toMatchObject({ action: "user.role_change", target_user_id: "user-1", details: { from: "user", to: "support" } });
  });

  it("asks for the email before giving Admin, in any capital letters", async () => {
    const { db, profiles } = fakeAdmin();
    const service = new AdminUserService(db, actor);

    expect(await service.setPlatformRole("support-1", "admin", null)).toEqual({ ok: false, error: "emailMismatch" });
    expect(await service.setPlatformRole("support-1", "admin", "wrong@example.com")).toEqual({ ok: false, error: "emailMismatch" });
    expect(profiles.find((p) => p.id === "support-1")?.platform_role).toBe("support");

    expect(await service.setPlatformRole("support-1", "admin", "  Helper@Example.com ")).toMatchObject({ ok: true });
    expect(profiles.find((p) => p.id === "support-1")?.platform_role).toBe("admin");
  });

  it("asks for the email before taking Admin away", async () => {
    const { db, profiles } = fakeAdmin();
    const service = new AdminUserService(db, actor);
    expect(await service.setPlatformRole("admin-2", "user", "nope")).toEqual({ ok: false, error: "emailMismatch" });
    expect(await service.setPlatformRole("admin-2", "user", "other@example.com")).toMatchObject({ ok: true });
    expect(profiles.find((p) => p.id === "admin-2")?.platform_role).toBe("user");
  });

  it("never changes your own role", async () => {
    const { db, profiles } = fakeAdmin();
    expect(await new AdminUserService(db, actor).setPlatformRole("admin-1", "user", "me@example.com")).toEqual({ ok: false, error: "self" });
    expect(profiles.find((p) => p.id === "admin-1")?.platform_role).toBe("admin");
  });

  it("never demotes the last active Admin", async () => {
    const { db, profiles } = fakeAdmin({
      profiles: [
        { id: "admin-1", full_name: "Me", platform_role: "admin", status: "blocked" },
        { id: "admin-2", full_name: "Other", platform_role: "admin", status: "active" },
      ],
    });
    expect(await new AdminUserService(db, actor).setPlatformRole("admin-2", "user", "other@example.com")).toEqual({ ok: false, error: "lastAdmin" });
    expect(profiles.find((p) => p.id === "admin-2")?.platform_role).toBe("admin");
  });

  it("refuses a blocked account, a change that changes nothing, and a missing user", async () => {
    const { db } = fakeAdmin();
    const service = new AdminUserService(db, actor);
    expect(await service.setPlatformRole("blocked-1", "support", null)).toEqual({ ok: false, error: "blocked" });
    expect(await service.setPlatformRole("support-1", "support", null)).toEqual({ ok: false, error: "same" });
    expect(await service.setPlatformRole("nobody", "support", null)).toEqual({ ok: false, error: "notFound" });
  });

  it("writes no audit row when the change fails", async () => {
    const { db, audit } = fakeAdmin({ writeFails: true });
    expect(await new AdminUserService(db, actor).setPlatformRole("user-1", "support", null)).toEqual({ ok: false, error: "failed" });
    expect(audit).toHaveLength(0);
  });
});

describe("AdminUserService.signOutEverywhere", () => {
  it("removes the logins through the database function and logs how many", async () => {
    const { db, rpcCalls, audit } = fakeAdmin({ signOutCount: 3 });
    const result = await new AdminUserService(db, actor).signOutEverywhere("user-1");

    expect(result).toEqual({ ok: true, auditSaved: true });
    expect(rpcCalls).toEqual([{ name: "admin_sign_out_user", args: { target: "user-1" } }]);
    expect(audit[0]).toMatchObject({ action: "user.sign_out_all", target_user_id: "user-1", details: { sessions: 3, email: "k***@example.com" } });
  });

  it("never signs yourself out, and says when the user is gone or the call fails", async () => {
    const own = fakeAdmin();
    expect(await new AdminUserService(own.db, actor).signOutEverywhere("admin-1")).toEqual({ ok: false, error: "self" });
    expect(own.rpcCalls).toHaveLength(0);

    expect(await new AdminUserService(fakeAdmin().db, actor).signOutEverywhere("nobody")).toEqual({ ok: false, error: "notFound" });

    const broken = fakeAdmin({ signOutFails: true });
    expect(await new AdminUserService(broken.db, actor).signOutEverywhere("user-1")).toEqual({ ok: false, error: "failed" });
    expect(broken.audit).toHaveLength(0);
  });
});
