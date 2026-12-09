import { describe, expect, it } from "vitest";
import { hasUserFilters, parseUserFilters, userListQuery } from "./user-filters";

describe("parseUserFilters", () => {
  it("reads the three filters", () => {
    expect(parseUserFilters({ role: "team", status: "blocked", plan: "pro" })).toEqual({ role: "team", status: "blocked", plan: "pro" });
  });

  it("ignores anything it does not know, so an odd address is never sent on as a filter", () => {
    expect(parseUserFilters({ role: "owner", status: "gone", plan: "gold" })).toEqual({ role: null, status: null, plan: null });
    expect(parseUserFilters({ role: "'; drop table profiles; --" })).toEqual({ role: null, status: null, plan: null });
    expect(parseUserFilters({})).toEqual({ role: null, status: null, plan: null });
  });

  it("takes the first value when a filter is repeated", () => {
    expect(parseUserFilters({ plan: ["free", "pro"] }).plan).toBe("free");
  });
});

describe("userListQuery and hasUserFilters", () => {
  const none = { role: null, status: null, plan: null } as const;

  it("builds an address query with only what is set", () => {
    expect(userListQuery({ filters: none })).toBe("");
    expect(userListQuery({ search: "a@b.c", filters: { ...none, plan: "pro" }, page: 3 })).toBe("q=a%40b.c&plan=pro&page=3");
    expect(userListQuery({ filters: { role: "team", status: "active", plan: null }, page: 1 })).toBe("role=team&status=active");
  });

  it("knows when a filter is on", () => {
    expect(hasUserFilters(none)).toBe(false);
    expect(hasUserFilters({ ...none, status: "blocked" })).toBe(true);
  });
});
