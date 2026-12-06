import { ChevronLeftIcon } from "lucide-react";
import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getReportText } from "@/components/reports/get-report-text";
import { ReportActions } from "@/components/reports/report-actions";
import { ReportDocument, periodOfReport } from "@/components/reports/report-document";
import { ReportPeriodPicker } from "@/components/reports/report-period-picker";
import { ReportViewedPing } from "@/components/reports/report-viewed-ping";
import { Skeleton } from "@/components/ui/skeleton";
import { UpgradeCard } from "@/components/reports/upgrade-card";
import { Link } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { utcIsoDate } from "@/lib/dates";
import { REPORT_KINDS, kindFromSlug, slugOf } from "@/lib/reports/report-kinds";
import { reportQuery } from "@/lib/reports/report-params";
import { requireReport } from "@/lib/reports/report-access";
import { loadReport, prepareReport } from "@/lib/reports/report-loader";
import { ReportLogoStore } from "@/lib/reports/report-logo";
import { shareTextOf } from "@/lib/reports/report-share";
import { planIncludes } from "@/lib/reports/report-switches";
import { StockReportRepository } from "@/lib/reports/stock-report-repository";
import { dashboardRoutes } from "@/lib/roles";
import { loadShopCatalogOnce } from "@/lib/shop-catalog";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { businessTypeOrDefault } from "@/lib/business/business-types";

/**
 * The 8 reports. Naming them here lets the page be prepared ahead (the menu knows
 * the address); any other word still ends in "not found".
 */
export function generateStaticParams() {
  return REPORT_KINDS.map((kind) => ({ kind: slugOf(kind) }));
}

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/dashboard/reports/[kind]">): Promise<Metadata> {
  const { locale, kind: slug } = await params;
  const kind = kindFromSlug(slug);
  if (!hasLocale(routing.locales, locale) || !kind) return {};

  const t = await getTranslations({ locale, namespace: "reports" });
  return { title: t(`kinds.${kind}.name`), robots: { index: false, follow: false } };
}

/**
 * /[locale]/dashboard/reports/[kind] — one report on the screen (spec D10): the
 * period to choose, the report itself, and the bar with Download PDF, Share
 * and Print (and Excel on Pro). The period is in the address (`?month=2026-11`), so
 * a report can be reopened or shared. Owner and Viewer; Staff and switched-off
 * reports 404; a Pro report on a shop that is not on Pro shows the upgrade card.
 */
export default function ReportPage({ params, searchParams }: PageProps<"/[locale]/dashboard/reports/[kind]">) {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6 sm:py-8">
      <Suspense fallback={<ReportSkeleton />}>
        <ReportContent params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function ReportContent({ params, searchParams }: PageProps<"/[locale]/dashboard/reports/[kind]">) {
  const { locale, kind: slug } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();

  const access = await requireReport(locale, slug);
  const { membership, kind, switches } = access;
  const t = await getTranslations({ locale, namespace: "reports" });

  const backLink = (
    <Link
      href={dashboardRoutes.reports}
      className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-primary hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      <ChevronLeftIcon aria-hidden="true" className="size-4 rtl:rotate-180" />
      {t("back")}
    </Link>
  );

  // A Pro report on a shop that is not on Pro: the upgrade card, and not a single number loaded.
  if (access.state === "locked") {
    return (
      <div className="space-y-5">
        {backLink}
        <UpgradeCard locale={locale} kind={kind} />
      </div>
    );
  }

  const today = utcIsoDate();
  const business = membership.business;
  const supabase = await createSupabaseServerClient();
  const { request, settings, facts } = await prepareReport(supabase, business, kind, await searchParams, today);
  const [loaded, shop, tShare, text, logo, stockChoices] = await Promise.all([
    loadReport(supabase, business.id, request, facts),
    loadShopCatalogOnce(supabase, business.id),
    getTranslations({ locale, namespace: "reports.share" }),
    getReportText(locale, business.currency),
    // The logo is a Pro feature: a shop that left Pro keeps the file but it is not printed.
    planIncludes(switches.shopTier, "pro") ? new ReportLogoStore(supabase).dataUrl(settings.logoPath) : null,
    // The Stock movement report can be narrowed to a product or a supplier of this shop.
    kind === "stock_movement" ? new StockReportRepository(supabase).choices(business.id) : undefined,
  ]);

  const period = periodOfReport(loaded.report);
  const shareText = shareTextOf({
    report: loaded.report,
    shop: business.name,
    periodText: text.period(period, (values) => t("doc.range", values)),
    t: (key, values) => tShare(key, values),
    text,
  });

  return (
    <div className="space-y-5">
      {backLink}

      <ReportPeriodPicker request={request} yearStartMonth={settings.yearStartMonth} serverToday={today} stockChoices={stockChoices} />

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
        variant="screen"
      />

      <ReportActions
        locale={locale}
        kind={kind}
        slug={slugOf(kind)}
        query={reportQuery(request)}
        shareText={shareText}
        canPdf={switches.pdf}
        canExcel={switches.excel}
      />
      <ReportViewedPing kind={kind} role={membership.role} />
    </div>
  );
}

function ReportSkeleton() {
  return (
    <div className="space-y-5" aria-hidden="true">
      <Skeleton className="h-6 w-28" />
      <Skeleton className="h-12 w-full rounded-full" />
      <Skeleton className="h-[32rem] w-full rounded-2xl" />
    </div>
  );
}
