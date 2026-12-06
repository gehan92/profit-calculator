import { allowedHere, resolveFeatures, type FeatureContext, type FeatureFlag, type FeaturePlan } from "@/lib/features/flag";
import { EMAIL_SWITCH, EXCEL_SWITCH, isStockKind, PDF_SWITCH, REPORT_KINDS, REPORT_KIND_INFO, type ReportKind } from "./report-kinds";

/** The plan a shop is on: the plan of its owner (`business_tier()`), or `null` when it is not known. */
export type ShopTier = FeaturePlan | null;

const PLAN_RANK: Readonly<Record<FeaturePlan, number>> = { free: 0, pro: 1, business: 2 };

/** True when a shop on `tier` has what a feature that needs `needed` includes. */
export function planIncludes(tier: ShopTier, needed: FeaturePlan): boolean {
  return PLAN_RANK[tier ?? "free"] >= PLAN_RANK[needed];
}

/** What one switch means for one person here. */
export type SwitchState = "on" | "locked" | "off";

export interface ReportSwitches {
  /** The plan the shop is on. */
  shopTier: ShopTier;
  /** The reports this person can open. */
  open: ReportKind[];
  /** Switched On for everybody, but the shop is not on the plan it needs: the page shows an upgrade card, never numbers. */
  locked: ReportKind[];
  /** PDF downloads are open. */
  pdf: boolean;
  /** Excel downloads are open (Pro). */
  excel: boolean;
  /** The monthly report by email is open (Pro). */
  email: boolean;
}

export interface ReportSwitchInput {
  /** The keys the database says are on for this person (`my_features()`). */
  enabledKeys: Iterable<string>;
  flags: readonly FeatureFlag[];
  /** The person's role and the language of the page. */
  context: FeatureContext;
  /** The plan of the shop being looked at. */
  shopTier: ShopTier;
}

/**
 * Whether one feature switch is open, locked behind the Pro plan, or off (spec
 * D7 + D10). Free features are decided by the database alone. A Pro feature
 * follows the SHOP's plan, not the viewer's: an accountant on the Free plan can
 * open the Pro reports of an owner who pays (spec D10 "Viewer"), and a Pro
 * accountant gets nothing extra from a shop on Free.
 */
export function switchState(key: string, input: ReportSwitchInput, resolved: ReadonlySet<string>): SwitchState {
  const flag = input.flags.find((candidate) => candidate.key === key);
  if (!flag || flag.status === "off" || !allowedHere(flag, input.context)) return "off";
  if (flag.minPlan === "free") return resolved.has(key) ? "on" : "off";

  // A Pro feature in testing, or being rolled out slowly, is decided for each person by the database.
  if (flag.status === "beta" || flag.rolloutPercent < 100) return resolved.has(key) ? "on" : "off";
  return planIncludes(input.shopTier, flag.minPlan) ? "on" : "locked";
}

export interface ReportSwitchesInput extends ReportSwitchInput {
  /**
   * What this person may do with the 8 stock reports in this shop (`resolveStockAccess(...).reports`):
   * the stock reports also depend on the shop keeping stock, so the switch alone does not say.
   * Left out, they are off.
   */
  stockReports?: SwitchState;
}

/** Which reports (and downloads) are open or locked for this person, in this shop and language. */
export function resolveReportSwitches(input: ReportSwitchesInput): ReportSwitches {
  const resolved = resolveFeatures(input.enabledKeys, input.flags, input.context);
  const state = (key: string) => switchState(key, input, resolved);
  const stateOf = (kind: ReportKind): SwitchState => (isStockKind(kind) ? (input.stockReports ?? "off") : state(REPORT_KIND_INFO[kind].switchKey));

  return {
    shopTier: input.shopTier,
    open: REPORT_KINDS.filter((kind) => stateOf(kind) === "on"),
    locked: REPORT_KINDS.filter((kind) => stateOf(kind) === "locked"),
    pdf: state(PDF_SWITCH) === "on",
    excel: state(EXCEL_SWITCH) === "on",
    email: state(EMAIL_SWITCH) === "on",
  };
}
