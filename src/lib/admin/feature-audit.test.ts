import { describe, expect, it } from "vitest";
import type { FeatureFlag } from "@/lib/features/flag";
import { featureAuditDetails } from "./feature-audit";

const flag = (overrides: Partial<FeatureFlag> = {}): FeatureFlag => ({
  key: "margin_vat",
  name: "Margin + VAT",
  description: null,
  category: "calculators",
  status: "off",
  minPlan: "free",
  lockedFree: true,
  alwaysOn: false,
  roles: null,
  locales: null,
  countries: null,
  rolloutPercent: 100,
  whatsNew: null,
  updatedAt: "2026-12-06T00:00:00Z",
  ...overrides,
});

describe("featureAuditDetails", () => {
  it("records only what the Admin changed, as it was and as it is now", () => {
    const details = featureAuditDetails(flag(), flag({ status: "on" }), { status: "on" });
    expect(details).toEqual({ key: "margin_vat", from: { status: "off" }, to: { status: "on" } });
  });

  it("records several changes together, with null for 'all'", () => {
    const before = flag({ roles: ["owner"], rolloutPercent: 50 });
    const after = flag({ roles: null, rolloutPercent: 100 });
    const details = featureAuditDetails(before, after, { roles: null, rolloutPercent: 100 });
    expect(details.from).toEqual({ roles: ["owner"], rolloutPercent: 50 });
    expect(details.to).toEqual({ roles: null, rolloutPercent: 100 });
  });

  it("ignores fields that were not part of the change", () => {
    const details = featureAuditDetails(flag({ whatsNew: "old" }), flag({ status: "beta", whatsNew: "old" }), { status: "beta" });
    expect(Object.keys(details.to)).toEqual(["status"]);
  });
});
