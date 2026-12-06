import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AutoPrint } from "@/components/reports/auto-print";
import { getReportText } from "@/components/reports/get-report-text";
import { ReportDocument } from "@/components/reports/report-document";
import type { BankCheckInfo } from "@/components/reports/bank-check-box";
import { absoluteUrl } from "@/config/site";
import { routing } from "@/i18n/routing";
import { businessTypeOrDefault } from "@/lib/business/business-types";
import { utcIsoDate } from "@/lib/dates";
import { printPageCss } from "@/lib/reports/print-css";
import { requireOpenReport } from "@/lib/reports/report-access";
import { reportDay, reportTime, shortReportId, timeZoneOf } from "@/lib/reports/report-format";
import { REPORT_KINDS, isProReport, kindFromSlug, slugOf } from "@/lib/reports/report-kinds";
import { loadReport, prepareReport } from "@/lib/reports/report-loader";
import { ReportLogoStore } from "@/lib/reports/report-logo";
import { ReportRepository } from "@/lib/reports/report-repository";
import { planIncludes } from "@/lib/reports/report-switches";
import { loadShopCatalogOnce } from "@/lib/shop-catalog";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * The 8 reports. Naming them here lets the page be prepared ahead (the menu knows
 * the address); any other word still ends in "not found".
 */
export function generateStaticParams() {
  return REPORT_KINDS.map((kind) => ({ kind: slugOf(kind) }));
}

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/dashboard/reports/[kind]/print">): Promise<Metadata> {
  const { locale, kind: slug } = await params;
  const kind = kindFromSlug(slug);
  if (!hasLocale(routing.locales, locale) || !kind) return {};

  const t = await getTranslations({ locale, namespace: "reports" });
  return { title: t(`kinds.${kind}.name`), robots: { index: false, follow: false } };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * /[locale]/dashboard/reports/[kind]/print — the A4 page used for printing and
 * for the PDF (spec D10): the same report as on the screen, without the menu
 * and the buttons, with the report ID, the date it was made and the page
 * numbers repeated at the foot of every page. It lives outside the dashboard
 * layout on purpose, so no menu is drawn.
 *
 * `?rid=` is the report ID written down when the PDF or the print was asked for;
 * `?print=1` opens the browser's print window.
 */
export default function PrintPage({ params, searchParams }: PageProps<"/[locale]/dashboard/reports/[kind]/print">) {
  return (
    <main className="mx-auto w-full max-w-[210mm] bg-white p-3 sm:p-6 print:p-0">
      <Suspense fallback={null}>
        <PrintContent params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function PrintContent({ params, searchParams }: PageProps<"/[locale]/dashboard/reports/[kind]/print">) {
  const { locale, kind: slug } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();

  const { membership, kind, switches } = await requireOpenReport(locale, slug);
  const search = await searchParams;
  const today = utcIsoDate();
  const business = membership.business;
  const rid = typeof search.rid === "string" && UUID.test(search.rid) ? search.rid : null;

  const supabase = await createSupabaseServerClient();
  const reports = new ReportRepository(supabase);
  const { request, settings, facts } = await prepareReport(supabase, business, kind, search, today);
  const [loaded, shop, made, t, text, logo] = await Promise.all([
    loadReport(supabase, business.id, request, facts),
    loadShopCatalogOnce(supabase, business.id),
    rid ? reports.findExport(business.id, rid) : Promise.resolve(null),
    getTranslations({ locale, namespace: "reports" }),
    getReportText(locale, business.currency),
    planIncludes(switches.shopTier, "pro") ? new ReportLogoStore(supabase).dataUrl(settings.logoPath) : null,
  ]);

  // The ID and the time are shown only for a report that was really written down for this shop and this kind.
  const known = made && made.kind === kind ? made : null;
  const timeZone = timeZoneOf(business.currency);
  const madeIso = known?.madeAt ?? new Date().toISOString();
  const when = `${text.day(reportDay(madeIso, timeZone))}${timeZone ? `, ${reportTime(madeIso, timeZone)}` : ""}`;
  const madeLine = [known ? t("doc.reportId", { id: shortReportId(known.id) }) : null, t("doc.madeAt", { when })]
    .filter(Boolean)
    .join(" · ");

  // A Bank-ready report that was written down with a check code prints the code and its QR picture.
  const bankCheck: BankCheckInfo | null =
    known?.verifyCode && known.expiresAt && !known.revoked
      ? {
          code: known.verifyCode,
          url: absoluteUrl(locale, `/verify/${known.verifyCode}`),
          validUntil: text.day(reportDay(known.expiresAt, timeZone)),
        }
      : null;

  const css = printPageCss({
    madeLine,
    source: t("doc.source"),
    // Free reports carry a small "Made with Profit Calculator" line; Pro reports do not.
    madeWith: isProReport(kind) ? null : t("doc.madeWith"),
    pageOf: t("doc.pageOf", { page: "{page}", total: "{total}" }),
  });

  return (
    <>
      <style>{css}</style>
      <ReportDocument
        locale={locale}
        shop={{
          name: business.name,
          type: businessTypeOrDefault(business.business_type),
          currency: business.currency,
          details: settings.details,
          logo,
        }}
        report={loaded.report}
        categories={shop.categories}
        truncated={loaded.truncated}
        today={today}
        bankCheck={bankCheck}
        variant="print"
      />
      {search.print === "1" && <AutoPrint />}
    </>
  );
}
