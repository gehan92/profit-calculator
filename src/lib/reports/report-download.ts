import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { hasLocale } from "next-intl";
import { NextResponse, type NextRequest } from "next/server";
import { routing } from "@/i18n/routing";
import type { AppLocale } from "@/i18n/config";
import { authorize } from "@/lib/auth/authorize";
import type { Business } from "@/lib/business/business-repository";
import { utcIsoDate } from "@/lib/dates";
import type { Database } from "@/lib/supabase/types";
import { loadReportSwitches } from "./report-access";
import { kindFromSlug, type ReportKind } from "./report-kinds";
import { prepareReport, type PreparedReport } from "./report-loader";
import type { ReportRequest } from "./report-params";
import type { ReportSwitches } from "./report-switches";

export type DownloadFormat = "pdf" | "xlsx";

/** Everything a download route needs once the person is allowed in. */
export interface OpenedDownload extends PreparedReport {
  locale: AppLocale;
  kind: ReportKind;
  business: Business;
  db: SupabaseClient<Database>;
  request: ReportRequest;
  switches: ReportSwitches;
}

export type DownloadGate = { ok: true; download: OpenedDownload } | { ok: false; response: NextResponse };

const refuse = (status: number): DownloadGate => ({ ok: false, response: new NextResponse(null, { status }) });

/**
 * The checks every report download starts with (spec D10): the language and the
 * report must exist; the person must be logged in as an Owner or a Viewer and not
 * asking too often; and the report and this kind of download must be switched On
 * (and the shop must be on the plan the report needs). Staff, a switched-off report
 * and a Pro report on a Free shop all get a plain 404, a person asking too fast a 429.
 */
export async function openReportDownload(
  request: NextRequest,
  params: { locale: string; kind: string },
  format: DownloadFormat,
): Promise<DownloadGate> {
  const kind = kindFromSlug(params.kind);
  if (!hasLocale(routing.locales, params.locale) || !kind) return refuse(404);
  const locale: AppLocale = params.locale;

  const access = await authorize("seeReports", { limit: format === "pdf" ? "reportPdf" : "reportExcel" });
  if (!access.ok) return refuse(access.error === "tooMany" ? 429 : access.error === "notLoggedIn" ? 401 : 404);

  const business = access.membership.business;
  const switches = await loadReportSwitches(access.supabase, { businessId: business.id, role: access.membership.role, locale });
  const downloadOn = format === "pdf" ? switches.pdf : switches.excel;
  if (!switches.open.includes(kind) || !downloadOn) return refuse(404);

  const prepared = await prepareReport(
    access.supabase,
    business,
    kind,
    Object.fromEntries(request.nextUrl.searchParams),
    utcIsoDate(),
  );
  return { ok: true, download: { ...prepared, locale, kind, business, db: access.supabase, switches } };
}
