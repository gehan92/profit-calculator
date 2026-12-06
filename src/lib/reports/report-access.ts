import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { notFound } from "next/navigation";
import { cache } from "react";
import type { AppLocale } from "@/i18n/config";
import { requireReportsPage, type DashboardContext } from "@/lib/auth/dashboard-access";
import { FeatureRepository } from "@/lib/features/feature-repository";
import type { MemberRole } from "@/lib/roles";
import { parseStockChoices } from "@/lib/stock/stock-settings";
import { resolveStockAccess } from "@/lib/stock/stock-switches";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/types";
import { kindFromSlug, type ReportKind } from "./report-kinds";
import { ReportRepository } from "./report-repository";
import { resolveReportSwitches, type ReportSwitches } from "./report-switches";

/**
 * Which reports (and downloads) are open for a person in a shop (spec D7 + D10):
 * the admin's feature switches, the person's role and language, and the plan of
 * the SHOP. Works with any logged-in client, so pages and download routes share it.
 */
export async function loadReportSwitches(
  db: SupabaseClient<Database>,
  input: { businessId: string; role: MemberRole; locale: AppLocale },
): Promise<ReportSwitches> {
  const features = new FeatureRepository(db);
  const [enabledKeys, flags, shopTier, shop] = await Promise.all([
    features.enabledKeys(),
    features.list(),
    new ReportRepository(db).shopTier(input.businessId),
    new ReportRepository(db).stockSettings(input.businessId),
  ]);
  const switchInput = { enabledKeys, flags, context: { role: input.role, locale: input.locale }, shopTier };
  // The stock reports also need a shop that keeps stock (its business type and its own Stock settings).
  const stockReports = resolveStockAccess(
    { ...switchInput, businessType: shop.businessType, choices: parseStockChoices(shop.stockSettings) },
    input.role,
  ).reports;
  return resolveReportSwitches({ ...switchInput, stockReports });
}

/** The same, for a page: one answer per request, shared by the hub and the report. */
const switchesForPage = cache((businessId: string, role: MemberRole, locale: AppLocale): Promise<ReportSwitches> =>
  createSupabaseServerClient().then((db) => loadReportSwitches(db, { businessId, role, locale })),
);

/** Which reports (and PDF / Excel downloads) are open or locked for the logged-in person on a dashboard page. */
export async function reportSwitches(context: DashboardContext, locale: AppLocale): Promise<ReportSwitches> {
  return switchesForPage(context.membership.business.id, context.membership.role, locale);
}

/** A report page is either open, or locked behind the Pro plan (the page then shows an upgrade card and no numbers). */
export interface ReportPageAccess extends DashboardContext {
  kind: ReportKind;
  switches: ReportSwitches;
  state: "open" | "locked";
}

/**
 * Opens one report's page: Owner and Viewer only, the report must exist and its
 * switch must be On. A Pro report on a shop that is not on Pro is "locked". Anything
 * else is a plain "page not found", so a switched-off report leaves no trace
 * (spec D7: no link, no page).
 */
export async function requireReport(locale: AppLocale, slug: string): Promise<ReportPageAccess> {
  const kind = kindFromSlug(slug);
  if (!kind) notFound();
  const context = await requireReportsPage(locale);
  const switches = await reportSwitches(context, locale);
  if (switches.open.includes(kind)) return { ...context, kind, switches, state: "open" };
  if (switches.locked.includes(kind)) return { ...context, kind, switches, state: "locked" };
  notFound();
}

/** Like `requireReport`, for the pages that only ever show numbers (the print page): a locked report is "not found" too. */
export async function requireOpenReport(locale: AppLocale, slug: string): Promise<ReportPageAccess> {
  const access = await requireReport(locale, slug);
  if (access.state === "locked") notFound();
  return access;
}
