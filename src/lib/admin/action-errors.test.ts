import { describe, expect, it } from "vitest";
import type { UserActionError } from "./admin-user-service";
import { ADMIN_ACTION_ERRORS, adminActionError } from "./action-errors";

describe("admin action errors", () => {
  it("has a sentence for every error the user service can return, plus the action-level ones", () => {
    const codes: (UserActionError | "invalid" | "notAllowed")[] = [
      "notFound", "self", "admin", "emailMismatch", "noEmail", "alreadyPro", "notGiven", "same", "blocked", "lastAdmin", "failed", "invalid", "notAllowed",
    ];
    for (const code of codes) expect(ADMIN_ACTION_ERRORS[code]).toMatch(/\w/);
  });

  it("falls back to the general sentence for a code it does not know", () => {
    expect(adminActionError("whatever")).toBe(ADMIN_ACTION_ERRORS.failed);
    expect(adminActionError("lastAdmin")).toContain("last active Admin");
  });
});
