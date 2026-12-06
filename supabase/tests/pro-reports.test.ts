import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { TestDatabase } from "./helpers/test-database";

/**
 * What the Pro reports need from the database (Part D10), migration 0016:
 * a shop is on the plan of its OWNER (so an accountant on the Free plan can open
 * the Pro reports of an owner who pays), and the private "logos" bucket where only
 * the Owner of a Pro shop adds a logo, the Owner and Viewer can read it, and nobody
 * else can touch it.
 */

let db: TestDatabase;
const ids = { owner: "", viewer: "", staff: "", stranger: "", proOwner: "", proViewer: "", shop: "", proShop: "" };

const tierOf = (user: string | null, shop: string) =>
  db.as(user, async (s) => (await s.query<{ t: string | null }>("select business_tier($1) as t", [shop])).rows[0].t);

const logoPath = (shop: string) => `${shop}/logo`;
const putLogo = (user: string, shop: string) =>
  db.as(user, (s) => s.query("insert into storage.objects (bucket_id, name, owner) values ('logos', $1, $2) returning id", [logoPath(shop), user]));
const logosVisibleTo = (user: string | null) =>
  db.as(user, async (s) => (await s.query<{ n: number }>("select count(*)::int as n from storage.objects where bucket_id = 'logos'")).rows[0].n);

beforeAll(async () => {
  db = await TestDatabase.create();
  ids.owner = await db.createUser("Free Owner");
  ids.viewer = await db.createUser("Free Viewer");
  ids.staff = await db.createUser("Free Staff");
  ids.stranger = await db.createUser("Stranger");
  ids.proOwner = await db.createUser("Pro Owner");
  ids.proViewer = await db.createUser("Accountant on the Free plan");

  const shop = (owner: string, name: string) =>
    db.as(owner, async (s) => (await s.query<{ id: string }>("insert into businesses (owner_id, name) values ($1, $2) returning id", [owner, name])).rows[0].id);
  ids.shop = await shop(ids.owner, "Free Shop");
  ids.proShop = await shop(ids.proOwner, "Pro Shop");
  await db.asService("insert into business_members (business_id, user_id, role) values ($1, $2, 'viewer'), ($1, $3, 'staff')", [ids.shop, ids.viewer, ids.staff]);
  await db.asService("insert into business_members (business_id, user_id, role) values ($1, $2, 'viewer')", [ids.proShop, ids.proViewer]);
  await db.asService(
    `insert into subscriptions (user_id, plan_code, gateway, gateway_subscription_id, status, currency, current_period_end)
     values ($1, 'pro_monthly', 'paddle', 'sub_pro_owner', 'active', 'USD', now() + interval '20 days')`,
    [ids.proOwner],
  );
}, 60_000);

afterAll(async () => {
  await db?.close();
});

describe("business_tier: the plan of the shop is the plan of its owner", () => {
  it("a Free owner's shop is on the Free plan, for the owner and for their Viewer", async () => {
    expect(await tierOf(ids.owner, ids.shop)).toBe("free");
    expect(await tierOf(ids.viewer, ids.shop)).toBe("free");
  });

  it("a Pro owner's shop is on Pro, also for an accountant (Viewer) who is on the Free plan", async () => {
    expect(await tierOf(ids.proOwner, ids.proShop)).toBe("pro");
    expect(await tierOf(ids.proViewer, ids.proShop)).toBe("pro");
    expect(await db.as(ids.proViewer, async (s) => (await s.query<{ t: string }>("select user_tier() as t")).rows[0].t)).toBe("free");
  });

  it("people outside the shop, and guests, get no answer at all", async () => {
    expect(await tierOf(ids.stranger, ids.proShop)).toBeNull();
    expect(await tierOf(ids.owner, ids.proShop)).toBeNull();
  });

  it("is not callable without a login", async () => {
    await expect(tierOf(null, ids.proShop)).rejects.toThrow();
  });

  it("follows the owner's plan: an owner whose plan ended is on Free again", async () => {
    await db.asService("update subscriptions set current_period_end = now() - interval '1 day' where user_id = $1", [ids.proOwner]);
    expect(await tierOf(ids.proViewer, ids.proShop)).toBe("free");
    await db.asService("update subscriptions set current_period_end = now() + interval '20 days' where user_id = $1", [ids.proOwner]);
    expect(await tierOf(ids.proViewer, ids.proShop)).toBe("pro");
  });
});

describe("the logos bucket", () => {
  it("is private and takes only a small PNG or JPG", async () => {
    const { rows } = await db.asService<{ public: boolean; file_size_limit: string; allowed_mime_types: string[] }>(
      "select public, file_size_limit, allowed_mime_types from storage.buckets where id = 'logos'",
    );
    expect(rows[0].public).toBe(false);
    expect(Number(rows[0].file_size_limit)).toBe(524_288);
    expect(rows[0].allowed_mime_types.toSorted()).toEqual(["image/jpeg", "image/png"]);
  });

  it("the Owner of a Pro shop adds the logo", async () => {
    await expect(putLogo(ids.proOwner, ids.proShop)).resolves.toBeDefined();
  });

  it("the Owner of a Free shop cannot add one", async () => {
    await expect(putLogo(ids.owner, ids.shop)).rejects.toThrow();
  });

  it("only the exact path <shop id>/logo is accepted", async () => {
    for (const name of [`${ids.proShop}/other.png`, `${ids.proShop}/sub/logo`, "logo", `${ids.stranger}/logo`]) {
      await expect(
        db.as(ids.proOwner, (s) => s.query("insert into storage.objects (bucket_id, name, owner) values ('logos', $1, $2)", [name, ids.proOwner])),
        name,
      ).rejects.toThrow();
    }
  });

  it("the Owner and the Viewer of the shop can read it; Staff, strangers and guests cannot", async () => {
    expect(await logosVisibleTo(ids.proOwner)).toBe(1);
    expect(await logosVisibleTo(ids.proViewer)).toBe(1);
    expect(await logosVisibleTo(ids.staff)).toBe(0);
    expect(await logosVisibleTo(ids.stranger)).toBe(0);
    expect(await logosVisibleTo(ids.owner)).toBe(0);
    expect(await logosVisibleTo(null)).toBe(0);
  });

  it("the Viewer cannot replace or remove it; a stranger cannot either", async () => {
    for (const user of [ids.proViewer, ids.stranger]) {
      const replaced = await db.as(user, (s) => s.query("update storage.objects set owner = $2 where bucket_id = 'logos' and name = $1 returning id", [logoPath(ids.proShop), user]));
      expect(replaced.rows).toHaveLength(0);
      const removed = await db.as(user, (s) => s.query("delete from storage.objects where bucket_id = 'logos' and name = $1 returning id", [logoPath(ids.proShop)]));
      expect(removed.rows).toHaveLength(0);
    }
    expect(await logosVisibleTo(ids.proOwner)).toBe(1);
  });

  it("the Owner replaces the logo while on Pro", async () => {
    const replaced = await db.as(ids.proOwner, (s) => s.query("update storage.objects set owner = $2 where bucket_id = 'logos' and name = $1 returning id", [logoPath(ids.proShop), ids.proOwner]));
    expect(replaced.rows).toHaveLength(1);
  });

  it("after leaving Pro the Owner cannot replace the logo any more, but can still remove it", async () => {
    await db.asService("update subscriptions set status = 'cancelled' where user_id = $1", [ids.proOwner]);
    await expect(
      db.as(ids.proOwner, (s) => s.query("update storage.objects set owner = $2 where bucket_id = 'logos' and name = $1 returning id", [logoPath(ids.proShop), ids.proOwner])),
    ).rejects.toThrow(/row-level security/);
    const removed = await db.as(ids.proOwner, (s) => s.query("delete from storage.objects where bucket_id = 'logos' and name = $1 returning id", [logoPath(ids.proShop)]));
    expect(removed.rows).toHaveLength(1);
  });
});
