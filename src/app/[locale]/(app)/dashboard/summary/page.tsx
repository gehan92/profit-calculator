import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { FileTextIcon } from "lucide-react";
import { Suspense } from "react";
import { CurrencyProvider } from "@/components/currency-context";
import { ShopCatalogProvider } from "@/components/shop-catalog-context";
import { SummaryView } from "@/components/summary/summary-view";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { requireDashboardPage } from "@/lib/auth/dashboard-access";
import { addDays, monthOf, shiftMonth, utcIsoDate } from "@/lib/dates";
import { monthRange, parseMonthParam } from "@/lib/entries/entry-filters";
import { EntryRepository } from "@/lib/entries/entry-repository";
import { MonthlySummary } from "@/lib/entries/monthly-summary";
import { CategoryCatalog } from "@/lib/categories/category";
import { categoryNameOf } from "@/lib/categories/category-labels";
import { reportSwitches } from "@/lib/reports/report-access";
import { dashboardRoutes } from "@/lib/roles";
import { loadShopCatalogOnce } from "@/lib/shop-catalog";
import { loadStockCosts } from "@/lib/stock/load-stock-costs";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/dashboard/summary">): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};

  const t = await getTranslations({ locale, namespace: "summary" });
  return { title: t("title"), robots: { index: false, follow: false } };
}

/**
 * /[locale]/dashboard/summary — the monthly summary (Part D2): Owner and
 * Viewer. The month comes from the address (`?month=2026-10`), so a month
 * can be reopened or shared. The numbers are added up on the server from
 * every entry of the month through the person's own login, so Row Level
 * Security applies (Staff are never sent here).
 */
export default function SummaryPage({ params, searchParams }: PageProps<"/[locale]/dashboard/summary">) {
  return (
    <div className="w-full px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <Suspense fallback={<SummaryPageSkeleton />}>
        <SummaryContent params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function SummaryContent({ params, searchParams }: PageProps<"/[locale]/dashboard/summary">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();

  const context = await requireDashboardPage(locale, dashboardRoutes.summary);
  const { membership } = context;
  const t = await getTranslations({ locale, namespace: "summary" });

  // The server does not know the phone's calendar: it opens on the current UTC
  // month, and the month arrows reach any other (the same as the Entries list).
  const defaultMonth = monthOf(utcIsoDate());
  const month = parseMonthParam((await searchParams).month, defaultMonth);

  const supabase = await createSupabaseServerClient();
  const entries = new EntryRepository(supabase);
  const businessId = membership.business.id;
  const lastMonth = shiftMonth(month, -1);
  const [thisRange, lastRange] = [monthRange(month), monthRange(lastMonth)];
  const [current, previous, currentCosts, previousCosts, shop, tCategory, reports] = await Promise.all([
    entries.listMonthForSummary(businessId, month),
    entries.listMonthForSummary(businessId, lastMonth),
    // The cost of the stock sold and lost (a shop that keeps stock); nothing for a shop that does not.
    loadStockCosts(supabase, businessId, thisRange.from, addDays(thisRange.before, -1)),
    loadStockCosts(supabase, businessId, lastRange.from, addDays(lastRange.before, -1)),
    loadShopCatalogOnce(supabase, businessId),
    getTranslations({ locale, namespace: "categories" }),
    reportSwitches(context, locale),
  ]);
  // The shop's own categories decide which costs are hidden costs (Settings → Categories).
  const catalog = new CategoryCatalog(shop.categories, (key) => categoryNameOf(tCategory, key));
  const summary = new MonthlySummary(catalog, month, current.entries, previous.entries, { current: currentCosts, previous: previousCosts });

  return (
    <div>
      <PageHeader
        title={t("title")}
        className="mb-6"
        actions={
          // Only once the admin has switched a report on (spec D7: a switched-off feature leaves no link).
          reports.open.length + reports.locked.length > 0 ? (
            <Button asChild variant="outline">
              <Link href={dashboardRoutes.reports}>
                <FileTextIcon data-icon="inline-start" aria-hidden="true" />
                {t("reportsLink")}
              </Link>
            </Button>
          ) : undefined
        }
      />
      <CurrencyProvider currency={membership.business.currency}>
        <ShopCatalogProvider categories={shop.categories} products={shop.products}>
          <SummaryView
            role={membership.role}
            snapshot={summary.toSnapshot()}
            defaultMonth={defaultMonth}
            truncated={current.truncated}
          />
        </ShopCatalogProvider>
      </CurrencyProvider>
    </div>
  );
}

function SummaryPageSkeleton() {
  return (
    <div className="space-y-6" aria-hidden="true">
      <Skeleton className="h-9 w-56" />
      <Skeleton className="h-14 w-full rounded-2xl sm:max-w-sm" />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Skeleton className="col-span-2 h-40 rounded-2xl" />
        <Skeleton className="h-40 rounded-2xl" />
        <Skeleton className="h-40 rounded-2xl" />
      </div>
      <Skeleton className="h-72 w-full rounded-2xl" />
    </div>
  );
}
