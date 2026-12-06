import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import { newBankCode } from "./bank-code";
import { bankCheckSummary } from "./pro-report-model";
import { loadReport, type ReportShopFacts } from "./report-loader";
import type { ReportRequest } from "./report-params";
import { DuplicateCodeError, ReportRepository, type ExportFormat } from "./report-repository";

/** How many times a new bank check code is tried if one is already taken (32^10 codes: this almost never repeats). */
const CODE_ATTEMPTS = 3;

/** A report that was written down, with its ID and, for a printed or PDF Bank-ready report, its check code. */
export interface ReportMade {
  id: string;
  madeAt: string;
  verifyCode: string | null;
}

/**
 * Writes down that a report was made (spec D10): a row with its kind, days and
 * language, whose short ID is printed in the footer. A Bank-ready report that is
 * downloaded as a PDF or printed also gets its bank check code, stored with only
 * the totals printed on it. Used by the PDF route, the Excel route and the print
 * button, so every way out is recorded the same way.
 */
export async function recordReportMade(input: {
  db: SupabaseClient<Database>;
  business: { id: string; currency: string };
  request: ReportRequest;
  facts: ReportShopFacts;
  format: ExportFormat;
  language: string;
}): Promise<ReportMade> {
  const { db, business, request } = input;
  const reports = new ReportRepository(db);
  const base = { businessId: business.id, kind: request.kind, period: request.period, format: input.format, language: input.language };

  const printed = input.format === "pdf" || input.format === "print";
  if (request.kind !== "bank" || !printed) return reports.recordExport(base);

  const { report } = await loadReport(db, business.id, request, input.facts);
  if (report.kind !== "bank") throw new Error("A bank report was expected");
  const summary = bankCheckSummary(report, business.currency);

  for (let attempt = 1; ; attempt++) {
    try {
      return await reports.recordExport({ ...base, check: { code: newBankCode(), summary } });
    } catch (error) {
      if (!(error instanceof DuplicateCodeError) || attempt >= CODE_ATTEMPTS) throw error;
    }
  }
}
