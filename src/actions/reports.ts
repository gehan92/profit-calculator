"use server";

import { z } from "zod";
import { LOCALES } from "@/i18n/config";
import { authorize } from "@/lib/auth/authorize";
import { refreshDashboard } from "@/lib/dashboard-cache";
import { utcIsoDate } from "@/lib/dates";
import { LOGO_MAX_BYTES } from "@/lib/reports/logo-file";
import { loadReportSwitches } from "@/lib/reports/report-access";
import { reportDetailsSchema } from "@/lib/reports/report-details";
import { recordReportMade } from "@/lib/reports/report-export";
import { REPORT_KINDS } from "@/lib/reports/report-kinds";
import { prepareReport } from "@/lib/reports/report-loader";
import { ReportLogoStore } from "@/lib/reports/report-logo";
import { ReportRepository } from "@/lib/reports/report-repository";
import { planIncludes } from "@/lib/reports/report-switches";

// ------------------------------------------------------- recordReportExport

export type RecordReportExportResult =
  | { ok: true; id: string; madeAt: string }
  | { ok: false; error: "invalid" | "notLoggedIn" | "notAllowed" | "saveFailed" };

const exportSchema = z.object({
  kind: z.enum(REPORT_KINDS),
  /** The report's address query ("month=2026-11"): read again here, so the days stored are the ones the server works out. */
  query: z.string().max(300),
  /** Downloads are written down by the PDF and Excel routes themselves. */
  format: z.enum(["print", "share"]),
  language: z.enum(LOCALES),
});

/**
 * Writes down that a report was printed or shared, and gives it its ID (the
 * "Report ID" in the footer). Only a label is stored: the kind, the days, the
 * language; never an amount (spec D10). Owner and Viewer, and only for a report
 * that is open for them: a switched-off or Pro report on a Free shop gets nothing.
 * A printed Bank-ready report also gets its check code (used on the print page).
 */
export async function recordReportExport(input: {
  kind: string;
  query: string;
  format: string;
  language: string;
}): Promise<RecordReportExportResult> {
  const parsed = exportSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };

  try {
    const access = await authorize("seeReports");
    if (!access.ok) return { ok: false, error: access.error };

    const { business, role } = { business: access.membership.business, role: access.membership.role };
    const switches = await loadReportSwitches(access.supabase, { businessId: business.id, role, locale: parsed.data.language });
    if (!switches.open.includes(parsed.data.kind)) return { ok: false, error: "notAllowed" };

    const search = Object.fromEntries(new URLSearchParams(parsed.data.query));
    const { request, facts } = await prepareReport(access.supabase, business, parsed.data.kind, search, utcIsoDate());
    const made = await recordReportMade({
      db: access.supabase,
      business,
      request,
      facts,
      format: parsed.data.format,
      language: parsed.data.language,
    });
    return { ok: true, id: made.id, madeAt: made.madeAt };
  } catch {
    return { ok: false, error: "saveFailed" };
  }
}

// --------------------------------------------------------- saveReportDetails

export type SaveReportDetailsResult =
  | { ok: true }
  | { ok: false; error: "invalid" | "tooLong" | "notLoggedIn" | "notAllowed" | "saveFailed" };

/**
 * Settings → Report details: what is printed at the top of the reports, and
 * the first month of the tax year. Owner only; the shop is the Owner's own
 * (found from the login, never sent by the form) and RLS checks again.
 */
export async function saveReportDetails(input: {
  ownerName: string;
  address: string;
  phone: string;
  registrationNo: string;
  includeNotes: boolean;
  yearStartMonth: number;
}): Promise<SaveReportDetailsResult> {
  const parsed = reportDetailsSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues.some((issue) => issue.message === "tooLong") ? "tooLong" : "invalid" };
  }

  try {
    const access = await authorize("editReportDetails");
    if (!access.ok) return { ok: false, error: access.error };

    const { yearStartMonth, ...details } = parsed.data;
    await new ReportRepository(access.supabase).saveSettings(access.membership.business.id, { details, yearStartMonth });
  } catch {
    return { ok: false, error: "saveFailed" };
  }

  refreshDashboard();
  return { ok: true };
}

// --------------------------------------------------------------- the logo

export type LogoResult =
  | { ok: true }
  | { ok: false; error: "empty" | "tooBig" | "notPicture" | "notPro" | "notLoggedIn" | "notAllowed" | "saveFailed" };

/**
 * Settings → Report details → Logo (Pro): a PNG or JPG of up to 500 KB, kept in the
 * private bucket at `<shop id>/logo` and printed at the top of the reports. Owner
 * only, and only while the shop is on Pro (the database checks both again).
 */
export async function saveReportLogo(formData: FormData): Promise<LogoResult> {
  const file = formData.get("logo");
  if (!(file instanceof File)) return { ok: false, error: "empty" };
  // Looked at before the file is read, so a huge upload is not pulled into memory.
  if (file.size > LOGO_MAX_BYTES) return { ok: false, error: "tooBig" };

  try {
    const access = await authorize("editReportDetails");
    if (!access.ok) return { ok: false, error: access.error };

    const business = access.membership.business;
    const reports = new ReportRepository(access.supabase);
    if (!planIncludes(await reports.shopTier(business.id), "pro")) return { ok: false, error: "notPro" };

    const checked = await new ReportLogoStore(access.supabase).save(business.id, new Uint8Array(await file.arrayBuffer()));
    if (!checked.ok) return { ok: false, error: checked.error };
    await reports.saveLogoPath(business.id, `${business.id}/logo`);
  } catch {
    return { ok: false, error: "saveFailed" };
  }

  refreshDashboard();
  return { ok: true };
}

/** Takes the logo off the reports and deletes the file (Owner only; also allowed after leaving Pro). */
export async function removeReportLogo(): Promise<LogoResult> {
  try {
    const access = await authorize("editReportDetails");
    if (!access.ok) return { ok: false, error: access.error };

    const businessId = access.membership.business.id;
    await new ReportLogoStore(access.supabase).remove(businessId);
    await new ReportRepository(access.supabase).saveLogoPath(businessId, null);
  } catch {
    return { ok: false, error: "saveFailed" };
  }

  refreshDashboard();
  return { ok: true };
}

// ------------------------------------------------------------ bank check codes

export type BankCheckResult = { ok: true } | { ok: false; error: "invalid" | "notLoggedIn" | "notAllowed" | "saveFailed" };

const bankCheckSchema = z.object({ id: z.uuid(), off: z.boolean() });

/**
 * Switches a bank check code off (the check page then says "Switched off by the
 * owner" and shows no numbers), or on again. Owner only; the database refuses
 * everybody else.
 */
export async function setBankCheckOff(input: { id: string; off: boolean }): Promise<BankCheckResult> {
  const parsed = bankCheckSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };

  try {
    const access = await authorize("editReportDetails");
    if (!access.ok) return { ok: false, error: access.error };

    await new ReportRepository(access.supabase).setBankCheckOff(access.membership.business.id, parsed.data.id, parsed.data.off);
  } catch {
    return { ok: false, error: "saveFailed" };
  }

  refreshDashboard();
  return { ok: true };
}
