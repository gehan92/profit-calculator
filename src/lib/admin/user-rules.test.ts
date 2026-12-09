import { describe, expect, it } from "vitest";
import { CONFIRM_WORD, matchesTyped, refuseRoleChange, refuseUserAction, roleChangeNeedsEmail } from "./user-rules";

describe("refuseUserAction", () => {
  it("lets an Admin act on an ordinary user or a Support user", () => {
    expect(refuseUserAction("admin-1", { id: "user-2", platformRole: "user" })).toBeNull();
    expect(refuseUserAction("admin-1", { id: "user-3", platformRole: "support" })).toBeNull();
  });

  it("never lets an Admin act on themselves", () => {
    expect(refuseUserAction("admin-1", { id: "admin-1", platformRole: "admin" })).toBe("self");
  });

  it("never lets an Admin act on another Admin", () => {
    expect(refuseUserAction("admin-1", { id: "admin-2", platformRole: "admin" })).toBe("admin");
  });
});

describe("matchesTyped", () => {
  it("accepts the email in any letter case, with spaces around it", () => {
    expect(matchesTyped("Kamala@Example.com", "kamala@example.com")).toBe(true);
    expect(matchesTyped("  kamala@example.com ", "kamala@example.com")).toBe(true);
    expect(matchesTyped("confirm", CONFIRM_WORD)).toBe(true);
  });

  it.each(["", "kamala", "kamala@example.co", "kamala@example.com.", "other@example.com"])(
    "refuses %j",
    (typed) => {
      expect(matchesTyped(typed, "kamala@example.com")).toBe(false);
    },
  );

  it("never matches when there is nothing to match (a user without an email)", () => {
    expect(matchesTyped("", "")).toBe(false);
    expect(matchesTyped("anything", "  ")).toBe(false);
  });
});

describe("refuseRoleChange", () => {
  const user = { id: "user-2", platformRole: "user" as const, blocked: false };
  const support = { id: "support-3", platformRole: "support" as const, blocked: false };
  const admin = { id: "admin-2", platformRole: "admin" as const, blocked: false };

  it("lets an Admin give and take Support and Admin roles", () => {
    expect(refuseRoleChange("admin-1", user, "support", 1)).toBeNull();
    expect(refuseRoleChange("admin-1", user, "admin", 1)).toBeNull();
    expect(refuseRoleChange("admin-1", support, "admin", 1)).toBeNull();
    expect(refuseRoleChange("admin-1", support, "user", 1)).toBeNull();
    expect(refuseRoleChange("admin-1", admin, "support", 1)).toBeNull();
  });

  it("never changes your own role", () => {
    expect(refuseRoleChange("admin-1", { id: "admin-1", platformRole: "admin", blocked: false }, "user", 3)).toBe("self");
  });

  it("refuses a change that changes nothing", () => {
    expect(refuseRoleChange("admin-1", support, "support", 1)).toBe("same");
  });

  it("does not give a team role to a blocked account, but may still take one away", () => {
    expect(refuseRoleChange("admin-1", { ...user, blocked: true }, "support", 1)).toBe("blocked");
    expect(refuseRoleChange("admin-1", { ...support, blocked: true }, "user", 1)).toBeNull();
  });

  it("never demotes the last Admin", () => {
    expect(refuseRoleChange("admin-1", admin, "user", 0)).toBe("lastAdmin");
    expect(refuseRoleChange("admin-1", admin, "support", 0)).toBe("lastAdmin");
  });
});

describe("roleChangeNeedsEmail", () => {
  it("asks for the email only when Admin is given or taken away", () => {
    expect(roleChangeNeedsEmail("user", "admin")).toBe(true);
    expect(roleChangeNeedsEmail("support", "admin")).toBe(true);
    expect(roleChangeNeedsEmail("admin", "support")).toBe(true);
    expect(roleChangeNeedsEmail("admin", "user")).toBe(true);
    expect(roleChangeNeedsEmail("user", "support")).toBe(false);
    expect(roleChangeNeedsEmail("support", "user")).toBe(false);
  });
});
