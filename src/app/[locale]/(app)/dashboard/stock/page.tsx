import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CurrencyProvider } from "@/components/currency-context";
import { StockList } from "@/components/stock/stock-list";
import { StockTour } from "@/components/stock/stock-tour";
import { StockUpgradeCard } from "@/components/stock/stock-upgrade-card";
import { Skeleton } from "@/components/ui/skeleton";
import { routing } from "@/i18n/routing";
import { utcIsoDate } from "@/lib/dates";
import { withoutCost } from "@/lib/products/product";
import { ProductRepository } from "@/lib/products/product-repository";
import { dashboardRoutes } from "@/lib/roles";
import { requireStockPage } from "@/lib/stock/stock-page";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function generateMetadata({ params }: PageProps<"/[locale]/dashboard/stock">): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};

  const t = await getTranslations({ locale, namespace: "stock" });
  return { title: t("title"), robots: { index: false, follow: false } };
}

/**
 * /[locale]/dashboard/stock — Stock (spec D11): what is on the shelf. Everyone in
 * the shop sees quantities; Owner and Viewer also see what it is worth at cost.
 * Pro, and only for a shop that counts stock.
 */
export default function StockPage({ params }: PageProps<"/[locale]/dashboard/stock">) {
  return (
    <div className="w-full px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <Suspense fallback={<StockSkeleton />}>
        <StockContent params={params} />
      </Suspense>
    </div>
  );
}

async function StockContent({ params }: Pick<PageProps<"/[locale]/dashboard/stock">, "params">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();

  const { membership, access, repository } = await requireStockPage(locale, dashboardRoutes.stock);
  if (access.state === "locked") return <StockUpgradeCard locale={locale} />;

  const businessId = membership.business.id;
  const [t, levels, values, products] = await Promise.all([
    getTranslations({ locale, namespace: "stock" }),
    repository.levels(businessId),
    // Staff get an empty list here: the database never gives them costs.
    repository.values(businessId),
    access.canAddStock ? new ProductRepository(await createSupabaseServerClient()).list(businessId) : [],
  ]);
  const canSeeCosts = membership.role !== "staff";
  const counted = new Set(levels.map((level) => level.productId));
  // This list shows no costs, so none are sent to the browser.
  const uncounted = products
    .filter((product) => !product.archived && product.unit !== "service" && !counted.has(product.id))
    .map(withoutCost);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{t("title")}</h1>
        {/* Staff never see what stock is worth, so their line does not mention it. */}
        <p className="mt-1 text-pretty text-muted-foreground">{t(canSeeCosts ? "subtitle" : "subtitleStaff")}</p>
      </div>

      {/* The first-time tour is for the owner, who is the one who enters the opening stock. */}
      {membership.role === "owner" && <StockTour businessId={businessId} />}

      <CurrencyProvider currency={membership.business.currency}>
        <StockList
          levels={levels}
          values={canSeeCosts ? values : []}
          today={utcIsoDate()}
          canOpenProduct={canSeeCosts}
          canAddStock={access.canAddStock}
          canSeeSuppliers={canSeeCosts}
          canCount={membership.role === "owner"}
          uncounted={uncounted}
          needsPro={access.needsPro}
        />
      </CurrencyProvider>
    </div>
  );
}

function StockSkeleton() {
  return (
    <div className="space-y-5" aria-hidden="true">
      <Skeleton className="h-8 w-40" />
      <Skeleton className="h-12 w-full rounded-xl" />
      <Skeleton className="h-24 w-full rounded-2xl" />
      <Skeleton className="h-24 w-full rounded-2xl" />
    </div>
  );
}
