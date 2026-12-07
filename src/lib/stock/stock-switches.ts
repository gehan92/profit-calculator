import { resolveFeatures } from "@/lib/features/flag";
import type { MemberRole } from "@/lib/roles";
import { STOCK_REPORTS_SWITCH } from "@/lib/reports/report-kinds";
import { planIncludes, switchState, type ReportSwitchInput, type SwitchState } from "@/lib/reports/report-switches";
import { resolveStockSettings, type StockSettingChoices, type StockSettings } from "./stock-settings";

/** The feature switches of stock (Admin → Features): the screens, and the Pro stock reports. */
export const STOCK_SWITCH = "stock";
export { STOCK_REPORTS_SWITCH };

/** What a person may do with stock in a shop, from the admin's switches, the shop's plan, the shop's own settings and the person's role. */
export interface StockAccess {
  /** `on`: the screens work. `locked`: the shop is not on Pro (an upgrade card shows). `off`: no menu item and no page. */
  state: SwitchState;
  /** The Pro stock reports (slow-moving, expiring, supplier balances, …). */
  reports: SwitchState;
  /** What applies to this shop: the business type's defaults, then the owner's choices. */
  settings: StockSettings;
  /** The person may add stock in: the Owner, or Staff when the owner allows it. */
  canAddStock: boolean;
  /**
   * The screens are open but nothing can be saved: the switch lets a Free shop in,
   * while the database (`stock_guard`) asks for Pro. The screens say so up front.
   */
  needsPro: boolean;
}

export interface StockAccessInput extends ReportSwitchInput {
  businessType: string | null;
  choices: StockSettingChoices;
}

/**
 * Whether stock is open, locked behind Pro or off for this person (spec D11). A
 * shop whose own Stock settings say "off" never sees stock, whatever the switch
 * says, so a salon is not shown a shelf it does not have.
 */
export function resolveStockAccess(input: StockAccessInput, role: MemberRole): StockAccess {
  const settings = resolveStockSettings(input.businessType, input.choices);
  const resolved = resolveFeatures(input.enabledKeys, input.flags, input.context);
  const stock = switchState(STOCK_SWITCH, input, resolved);
  const state: SwitchState = settings.stock ? stock : "off";
  // A locked shop shows its upgrade card to the owner only: Staff and Viewers cannot buy a plan.
  const visible: SwitchState = state === "locked" && role !== "owner" ? "off" : state;
  const reports: SwitchState = visible === "off" ? "off" : switchState(STOCK_REPORTS_SWITCH, input, resolved);

  return {
    state: visible,
    reports,
    settings,
    canAddStock: visible === "on" && (role === "owner" || (role === "staff" && settings.staff_stock_in)),
    needsPro: visible === "on" && !planIncludes(input.shopTier, "pro"),
  };
}
