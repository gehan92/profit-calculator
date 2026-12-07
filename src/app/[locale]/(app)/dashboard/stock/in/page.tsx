import { ArrowLeftIcon } from "lucide-react";
import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CurrencyProvider } from "@/components/currency-context";
import { StockInForm } from "@/components/stock/stock-in-form";
import { StockUpgradeCard } from "@/components/stock/stock-upgrade-card";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { utcIsoDate } from "@/lib/dates";
import { withoutCost } from "@/lib/products/product";
import { ProductRepository } from "@/lib/products/product-repository";
import { dashboardRoutes } from "@/lib/roles";
import { requireStockPage } from "@/lib/stock/stock-page";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function generateMetadata({ params }: PageProps<"/[locale]/dashboard/stock/in">): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};

  const t = await getTranslations({ locale, namespace: "stock" });
  return { title: t("stockIn"), robots: { index: false, follow: false } };
}

/**
 * /[locale]/dashboard/stock/in — Stock in (spec D11): a new load of goods becomes a
 * batch with its own cost and price. Owner; Staff only when Stock settings allow it.
 */
export default function StockInPage({ params, searchParams }: PageProps<"/[locale]/dashboard/stock/in">) {
  return (
    <div className="w-full px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <Suspense fallback={<Skeleton aria-hidden="true" className="h-[40rem] w-full rounded-2xl" />}>
        <StockInContent params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function StockInContent({ params, searchParams }: Pick<PageProps<"/[locale]/dashboard/stock/in">, "params" | "searchParams">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();

  const { membership, access, repository } = await requireStockPage(locale, dashboardRoutes.stockIn);
  if (access.state === "locked") return <StockUpgradeCard locale={locale} />;
  // Staff only get in when the owner allows it in Stock settings.
  if (!access.canAddStock) notFound();

  const { product } = await searchParams;
  const businessId = membership.business.id;
  const supabase = await createSupabaseServerClient();
  const wanted = typeof product === "string" ? product : null;
  const isOwner = membership.role === "owner";
  const productRepository = new ProductRepository(supabase);
  const [t, allProducts, suppliers, lastLoads, companyNames] = await Promise.all([
    getTranslations({ locale, namespace: "stock" }),
    productRepository.list(businessId),
    repository.suppliers(businessId),
    // Costs and company suggestions are for the Owner only.
    isOwner ? repository.lastLoads(businessId) : [],
    isOwner ? productRepository.companyNames(businessId) : [],
  ]);
  // Staff never see what goods cost; a service is not something to stock.
  const products = allProducts
    .filter((candidate) => !candidate.archived && candidate.unit !== "service")
    .map((candidate) => (membership.role === "staff" ? withoutCost(candidate) : candidate));

  return (
    <>
      <Link
        href={dashboardRoutes.stock}
        className="-ml-2 inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeftIcon aria-hidden="true" className="size-4" />
        {t("backToStock")}
      </Link>
      <h1 className="mt-2 mb-6 text-2xl font-bold tracking-tight sm:text-3xl text-balance">{t("stockIn")}</h1>
      <div className="@container">
        <CurrencyProvider currency={membership.business.currency}>
          <StockInForm
            products={products}
            suppliers={suppliers}
            settings={access.settings}
            today={utcIsoDate()}
            initialProductId={wanted}
            canAddSupplier={isOwner}
            canAddProduct={isOwner}
            lastLoads={lastLoads}
            companyNames={companyNames}
            needsPro={access.needsPro}
            afterSave={isOwner ? "product" : "list"}
          />
        </CurrencyProvider>
      </div>
    </>
  );
}
