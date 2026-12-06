import { ArrowLeftIcon } from "lucide-react";
import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CurrencyProvider } from "@/components/currency-context";
import { StockUpgradeCard } from "@/components/stock/stock-upgrade-card";
import { ToBuyList } from "@/components/stock/to-buy-list";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { dashboardRoutes } from "@/lib/roles";
import { requireStockPage } from "@/lib/stock/stock-page";
import { buildToBuyList, isOutOfStock } from "@/lib/stock/to-buy";

export async function generateMetadata({ params }: PageProps<"/[locale]/dashboard/stock/to-buy">): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};

  const t = await getTranslations({ locale, namespace: "stock.toBuy" });
  return { title: t("title"), robots: { index: false, follow: false } };
}

/**
 * /[locale]/dashboard/stock/to-buy — the To buy list (spec D11): products that are low
 * or finished, with the last buying price and supplier, to send on WhatsApp. Owner and
 * Viewer (it shows costs); a shop that is not on Pro sees the upgrade card.
 */
export default function ToBuyPage({ params }: PageProps<"/[locale]/dashboard/stock/to-buy">) {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6 sm:py-8">
      <Suspense fallback={<Skeleton aria-hidden="true" className="h-96 w-full rounded-2xl" />}>
        <ToBuyContent params={params} />
      </Suspense>
    </div>
  );
}

async function ToBuyContent({ params }: Pick<PageProps<"/[locale]/dashboard/stock/to-buy">, "params">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();

  const { membership, access, repository } = await requireStockPage(locale, dashboardRoutes.stockToBuy);
  if (access.state === "locked") return <StockUpgradeCard locale={locale} />;

  const businessId = membership.business.id;
  const [t, tStock, levels, suppliers] = await Promise.all([
    getTranslations({ locale, namespace: "stock.toBuy" }),
    getTranslations({ locale, namespace: "stock" }),
    repository.levels(businessId),
    repository.suppliers(businessId),
  ]);
  const wanted = levels.filter((level) => level.low || isOutOfStock(level));
  const lastBuys = await repository.lastBuys(wanted.map((level) => level.productId));
  const items = buildToBuyList(levels, lastBuys, new Map(suppliers.map((supplier) => [supplier.id, supplier.name])));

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
        <ToBuyList items={items} shopName={membership.business.name} />
      </CurrencyProvider>
    </>
  );
}
