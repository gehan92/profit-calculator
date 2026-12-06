import type { SupabaseClient } from "@supabase/supabase-js";
import type { IsoDate } from "@/lib/dates";
import type { Period } from "@/lib/report-periods";
import type { Database } from "@/lib/supabase/types";
import { isBankCode, normalizeBankCode } from "./bank-code";
import { parseBankCheckSummary, type BankCheckSummary } from "./pro-report-model";

/**
 * What the public check page (spec D10, "Bank check") says about a code: whether
 * the paper is real, and for a valid code the totals that were printed on it.
 * A switched-off or expired code gives its state and no numbers.
 */
export type ReportCheck =
  | { state: "unknown" }
  | { state: "revoked" | "expired"; shop: string }
  | {
      state: "valid";
      shop: string;
      kind: string;
      period: Period;
      madeAt: string;
      /** `null` only if the stored totals cannot be read. */
      summary: BankCheckSummary | null;
    };

type VerifyRow = Database["public"]["Functions"]["verify_report"]["Returns"][number];

/** Turns the database's answer into what the page needs. */
export function checkFromRow(row: VerifyRow | undefined): ReportCheck {
  if (!row) return { state: "unknown" };
  if (row.status === "revoked" || row.status === "expired") return { state: row.status, shop: row.shop };
  if (row.status !== "valid") return { state: "unknown" };
  return {
    state: "valid",
    shop: row.shop,
    kind: row.kind,
    period: { start: row.period_start as IsoDate, end: row.period_end as IsoDate },
    madeAt: row.made_at,
    summary: parseBankCheckSummary(row.summary),
  };
}

/** The code as typed in an address, or `null` when it cannot be a code (no database call is made for it). */
export function codeFromAddress(raw: string): string | null {
  let text: string;
  try {
    text = decodeURIComponent(raw);
  } catch {
    // A broken "%" sequence in the address is not a code.
    return null;
  }
  const code = normalizeBankCode(text);
  return isBankCode(code) ? code : null;
}

/** Looks a code up. Anyone may ask: the database answers only with what the check page shows. */
export async function findReportCheck(db: SupabaseClient<Database>, code: string): Promise<ReportCheck> {
  const { data, error } = await db.rpc("verify_report", { p_code: code });
  if (error) throw new Error(`Could not check the report: ${error.message}`);
  return checkFromRow(data[0]);
}
