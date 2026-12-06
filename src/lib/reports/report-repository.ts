import type { SupabaseClient } from "@supabase/supabase-js";
import type { IsoDate } from "@/lib/dates";
import type { FeaturePlan } from "@/lib/features/flag";
import type { Period } from "@/lib/report-periods";
import type { Database, Json, Tables } from "@/lib/supabase/types";
import { bankCodeExpiry } from "./bank-code";
import type { BankCheckSummary, ProductRow } from "./pro-report-model";
import { parseReportDetails, reportDetailsToJson, type ReportDetails } from "./report-details";
import type { ReportKind } from "./report-kinds";
import { totalsFromRow, type CategoryRow, type PeriodRow, type Totals } from "./report-model";
import type { ShopTier } from "./report-switches";

/** Thrown when Supabase refuses or fails a report query. */
export class ReportQueryError extends Error {
  constructor(action: string, cause: { message: string }) {
    super(`Could not ${action}: ${cause.message}`);
    this.name = "ReportQueryError";
  }
}

/** How a report was taken out of the site. */
export type ExportFormat = "pdf" | "xlsx" | "share" | "print";

/** What the owner set for the reports of one shop. */
export interface ShopReportSettings {
  details: ReportDetails;
  /** 1 = January … 12 = December. */
  yearStartMonth: number;
  /** Where the logo is kept (Pro), or `null`. */
  logoPath: string | null;
  /** The day the shop was set up: "Recording on Profit Calculator since" (UTC date). */
  startedOn: IsoDate;
  /** The shop's owner (to tell the owner's stock lines from Staff's). */
  ownerId: string;
}

/** One line of "Recent reports". */
export interface MadeReport {
  id: string;
  kind: ReportKind;
  period: Period;
  format: ExportFormat;
  language: string;
  madeAt: string;
  /** The bank check code, for a Bank-ready report made as a PDF or printout. */
  verifyCode: string | null;
  expiresAt: string | null;
  /** The owner switched the code off. */
  revoked: boolean;
}

/** A bank check code of the shop, for the "Bank check codes" list. */
export interface BankCheck {
  id: string;
  code: string;
  period: Period;
  madeAt: string;
  expiresAt: string;
  revoked: boolean;
}

/** The longest list of recent reports. */
export const RECENT_REPORTS_LIMIT = 12;

/** The longest list of bank check codes shown. */
export const BANK_CHECKS_LIMIT = 20;

/** The database refuses a code that exists already: the caller makes another one. */
const UNIQUE_VIOLATION = "23505";

const MADE_COLUMNS = "id, kind, period_start, period_end, format, language, created_at, verify_code, expires_at, revoked" as const;

/**
 * Reads the numbers behind the reports (migrations 0015 and 0016) and the list of
 * reports made. Every call goes through the person's own login, so Row Level
 * Security and the role check inside each function decide what comes back: Owner
 * and Viewer see their shop's figures, Staff and everybody else get nothing.
 */
export class ReportRepository {
  constructor(private readonly db: SupabaseClient<Database>) {}

  /** Totals of a period; all zero when nothing was recorded. */
  async totals(businessId: string, period: Period): Promise<Totals> {
    const { data, error } = await this.db.rpc("report_summary", {
      b: businessId,
      d1: period.start,
      d2: period.end,
    });
    if (error) throw new ReportQueryError("add up the report", error);
    return totalsFromRow(data[0]);
  }

  /** Money by category in a period. */
  async categories(businessId: string, period: Period): Promise<CategoryRow[]> {
    const { data, error } = await this.db.rpc("report_by_category", {
      b: businessId,
      d1: period.start,
      d2: period.end,
    });
    if (error) throw new ReportQueryError("add up the categories", error);
    return data;
  }

  /** Every day (or month) of a period, empty ones included. */
  async series(businessId: string, period: Period, grain: "day" | "month"): Promise<PeriodRow[]> {
    const { data, error } = await this.db.rpc("report_by_period", {
      b: businessId,
      d1: period.start,
      d2: period.end,
      grain,
    });
    if (error) throw new ReportQueryError("add up the days", error);
    return data;
  }

  /** Sales of each product that sold in a period, most profit first. */
  async products(businessId: string, period: Period): Promise<ProductRow[]> {
    const { data, error } = await this.db.rpc("report_products", {
      b: businessId,
      d1: period.start,
      d2: period.end,
    });
    if (error) throw new ReportQueryError("add up the products", error);
    return data;
  }

  /** The plan the shop is on (its owner's plan); `null` when it is not known. */
  async shopTier(businessId: string): Promise<ShopTier> {
    const { data, error } = await this.db.rpc("business_tier", { b: businessId });
    if (error) throw new ReportQueryError("find the plan", error);
    const plans: readonly string[] = ["free", "pro", "business"] satisfies FeaturePlan[];
    return plans.includes(data) ? (data as FeaturePlan) : null;
  }

  /** What decides whether a shop keeps stock: its business type and its own Stock settings (raw, as saved). */
  async stockSettings(businessId: string): Promise<{ businessType: string | null; stockSettings: Json }> {
    const { data, error } = await this.db.from("businesses").select("business_type, stock_settings").eq("id", businessId).single();
    if (error) throw new ReportQueryError("load the stock settings", error);
    return { businessType: data.business_type, stockSettings: data.stock_settings };
  }

  /** The owner's choices for the reports, with sensible empty values. */
  async settings(businessId: string): Promise<ShopReportSettings> {
    const { data, error } = await this.db
      .from("businesses")
      .select("report_details, year_start_month, logo_path, created_at, owner_id")
      .eq("id", businessId)
      .single();
    if (error) throw new ReportQueryError("load the report details", error);
    return {
      details: parseReportDetails(data.report_details),
      yearStartMonth: data.year_start_month,
      logoPath: data.logo_path,
      startedOn: data.created_at.slice(0, 10),
      ownerId: data.owner_id,
    };
  }

  /** Saves what the owner chose to print and the first month of the tax year (Owner only: RLS decides). */
  async saveSettings(businessId: string, input: { details: ReportDetails; yearStartMonth: number }): Promise<void> {
    const { data, error } = await this.db
      .from("businesses")
      .update({ report_details: reportDetailsToJson(input.details), year_start_month: input.yearStartMonth })
      .eq("id", businessId)
      .select("id");
    if (error) throw new ReportQueryError("save the report details", error);
    // RLS hides a shop from anybody but its owner, and an update of a hidden row changes nothing.
    if (data.length === 0) throw new ReportQueryError("save the report details", { message: "not allowed" });
  }

  /** Remembers where the logo is kept, or that there is none (Owner only). */
  async saveLogoPath(businessId: string, logoPath: string | null): Promise<void> {
    const { data, error } = await this.db.from("businesses").update({ logo_path: logoPath }).eq("id", businessId).select("id");
    if (error) throw new ReportQueryError("save the logo", error);
    if (data.length === 0) throw new ReportQueryError("save the logo", { message: "not allowed" });
  }

  /**
   * Writes down that a report was made and gives it its ID and time. Only a
   * label of the report is stored: the kind, the days, the language; no
   * amounts and no notes. A Bank-ready report also gets its check code, with the
   * totals printed on it and the day the code stops working.
   */
  async recordExport(input: {
    businessId: string;
    kind: ReportKind;
    period: Period;
    format: ExportFormat;
    language: string;
    check?: { code: string; summary: BankCheckSummary };
  }): Promise<{ id: string; madeAt: string; verifyCode: string | null }> {
    const { data, error } = await this.db
      .from("report_exports")
      .insert({
        business_id: input.businessId,
        kind: input.kind,
        period_start: input.period.start,
        period_end: input.period.end,
        format: input.format,
        language: input.language,
        ...(input.check
          ? {
              verify_code: input.check.code,
              summary: input.check.summary as unknown as Database["public"]["Tables"]["report_exports"]["Insert"]["summary"],
              expires_at: bankCodeExpiry().toISOString(),
            }
          : {}),
      })
      .select("id, created_at, verify_code")
      .single();
    if (error) {
      if (error.code === UNIQUE_VIOLATION) throw new DuplicateCodeError();
      throw new ReportQueryError("record the report", error);
    }
    return { id: data.id, madeAt: data.created_at, verifyCode: data.verify_code };
  }

  /** One report that was made, to print its ID and time again; `null` when it is not this shop's. */
  async findExport(businessId: string, id: string): Promise<MadeReport | null> {
    const { data, error } = await this.db
      .from("report_exports")
      .select(MADE_COLUMNS)
      .eq("business_id", businessId)
      .eq("id", id)
      .maybeSingle();
    if (error) throw new ReportQueryError("find the report", error);
    return data ? ReportRepository.madeFromRow(data) : null;
  }

  /** The reports made lately, newest first. */
  async recent(businessId: string, limit = RECENT_REPORTS_LIMIT): Promise<MadeReport[]> {
    const { data, error } = await this.db
      .from("report_exports")
      .select(MADE_COLUMNS)
      .eq("business_id", businessId)
      .order("created_at", { ascending: false })
      .limit(limit);
    if (error) throw new ReportQueryError("load the recent reports", error);
    return data.map(ReportRepository.madeFromRow);
  }

  /** The bank check codes of the shop, newest first (a code is made for each bank report that is downloaded or printed). */
  async bankChecks(businessId: string, limit = BANK_CHECKS_LIMIT): Promise<BankCheck[]> {
    const { data, error } = await this.db
      .from("report_exports")
      .select(MADE_COLUMNS)
      .eq("business_id", businessId)
      .eq("kind", "bank")
      .not("verify_code", "is", null)
      .order("created_at", { ascending: false })
      .limit(limit);
    if (error) throw new ReportQueryError("load the bank check codes", error);
    return data.flatMap((row) => {
      const made = ReportRepository.madeFromRow(row);
      return made.verifyCode && made.expiresAt
        ? [{ id: made.id, code: made.verifyCode, period: made.period, madeAt: made.madeAt, expiresAt: made.expiresAt, revoked: made.revoked }]
        : [];
    });
  }

  /** Switches a bank check code off or on again (Owner only: the database refuses anybody else). */
  async setBankCheckOff(businessId: string, id: string, off: boolean): Promise<void> {
    const { data, error } = await this.db
      .from("report_exports")
      .update({ revoked: off })
      .eq("business_id", businessId)
      .eq("id", id)
      .not("verify_code", "is", null)
      .select("id");
    if (error) throw new ReportQueryError("change the bank check code", error);
    if (data.length === 0) throw new ReportQueryError("change the bank check code", { message: "not allowed" });
  }

  private static madeFromRow(
    row: Pick<
      Tables<"report_exports">,
      "id" | "kind" | "period_start" | "period_end" | "format" | "language" | "created_at" | "verify_code" | "expires_at" | "revoked"
    >,
  ): MadeReport {
    return {
      id: row.id,
      kind: row.kind as ReportKind,
      period: { start: row.period_start as IsoDate, end: row.period_end as IsoDate },
      format: row.format as ExportFormat,
      language: row.language,
      madeAt: row.created_at,
      verifyCode: row.verify_code,
      expiresAt: row.expires_at,
      revoked: row.revoked,
    };
  }
}

/** A freshly made bank check code is already used by another report: make a new one. */
export class DuplicateCodeError extends Error {
  constructor() {
    super("The bank check code already exists");
    this.name = "DuplicateCodeError";
  }
}
