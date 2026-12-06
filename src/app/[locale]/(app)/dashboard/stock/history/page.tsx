import { ArrowLeftIcon } from "lucide-react";
import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CurrencyProvider } from "@/components/currency-context";
import { StockHistoryView } from "@/components/stock/stock-history-view";
import { StockUpgradeCard } from "@/components/stock/stock-upgrade-card";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { utcIsoDate } from "@/lib/dates";
import { dashboardRoutes } from "@/lib/roles";
import { historyQuery, parseHistoryFilters } from "@/lib/stock/history-filters";
import { requireStockPage } from "@/lib/stock/stock-page";
import type { StockProductInfo } from "@/lib/stock/stock-repository";

export async function generateMetadata({ params }: PageProps<"/[locale]/dashboard/stock/history">): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};

  const t = await getTranslations({ locale, namespace: "stock.historyScreen" });
  return { title: t("title"), robots: { index: false, follow: false } };
}

/**
 * /[locale]/dashboard/stock/history — every change to the shop's stock with filters and a
 * download (spec D11). The filters are in the address (`?kind=sale&period=month`), so a view
 * can be shared with a Viewer. Owner and Viewer (it shows costs); not on Pro → the upgrade card.
 */
export default function StockHistoryPage({ params, searchParams }: PageProps<"/[locale]/dashboard/stock/history">) {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6 sm:py-8">
      <Suspense fallback={<Skeleton aria-hidden="true" className="h-96 w-full rounded-2xl" />}>
        <HistoryContent params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function HistoryContent({ params, searchParams }: Pick<PageProps<"/[locale]/dashboard/stock/history">, "params" | "searchParams">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();

  const { membership, access, repository } = await requireStockPage(locale, dashboardRoutes.stockHistory);
  if (access.state === "locked") return <StockUpgradeCard locale={locale} />;

  const businessId = membership.business.id;
  const filters = parseHistoryFilters(await searchParams);
  const [t, tStock, levels, suppliers, { movements, total }] = await Promise.all([
    getTranslations({ locale, namespace: "stock.historyScreen" }),
    getTranslations({ locale, namespace: "stock" }),
    repository.levels(businessId),
    repository.allSuppliers(businessId),
    repository.historyPage(businessId, filters, utcIsoDate()),
  ]);
  const productInfo = [...(await repository.productInfo(movements.map((movement) => movement.productId))).values()];
  const products: StockProductInfo[] = levels.map((level) => ({ id: level.productId, name: level.name, unit: level.unit, looseUnit: level.looseUnit, packSize: level.packSize }));

  return (
    <>
      <Link
        href={dashboardRoutes.stock}
        className="-ml-2 inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeftIcon aria-hidden="true" className="size-4" />
        {tStock("backToStock")}
      </Link>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight">{t("title")}</h1>
      <p className="mt-1 mb-5 text-pretty text-muted-foreground">{t("subtitle")}</p>
      <CurrencyProvider currency={membership.business.currency}>
        <StockHistoryView
          filters={filters}
          movements={movements}
          total={total}
          products={products}
          suppliers={suppliers}
          productInfo={productInfo}
          query={historyQuery(filters, { page: 1 })}
          canOpenProduct
        />
      </CurrencyProvider>
    </>
  );
}
