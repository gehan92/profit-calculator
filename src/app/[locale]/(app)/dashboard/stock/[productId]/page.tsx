import { ArrowLeftIcon } from "lucide-react";
import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { CurrencyProvider } from "@/components/currency-context";
import { ProductStockView } from "@/components/stock/product-stock-view";
import { StockUpgradeCard } from "@/components/stock/stock-upgrade-card";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { utcIsoDate } from "@/lib/dates";
import { ProductRepository } from "@/lib/products/product-repository";
import { dashboardRoutes } from "@/lib/roles";
import { requireStockPage } from "@/lib/stock/stock-page";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function generateMetadata({ params }: PageProps<"/[locale]/dashboard/stock/[productId]">): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};

  const t = await getTranslations({ locale, namespace: "stock" });
  return { title: t("title"), robots: { index: false, follow: false } };
}

/**
 * One example id, so the page can be prepared ahead (the header reads the address, which a
 * production build only accepts for a page that is prepared). Any other product is looked up
 * when it is asked for.
 */
export function generateStaticParams() {
  return [{ productId: "00000000-0000-0000-0000-000000000000" }];
}

/**
 * /[locale]/dashboard/stock/[productId] — one product's stock: its batches (each with
 * its own cost and price) and the history of every change. Owner and Viewer; Staff
 * only see the list, because the batches show what the goods cost.
 */
export default function ProductStockPage({ params }: PageProps<"/[locale]/dashboard/stock/[productId]">) {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6 sm:py-8">
      <Suspense fallback={<Skeleton aria-hidden="true" className="h-96 w-full rounded-2xl" />}>
        <ProductStockContent params={params} />
      </Suspense>
    </div>
  );
}

async function ProductStockContent({ params }: Pick<PageProps<"/[locale]/dashboard/stock/[productId]">, "params">) {
  const { locale, productId } = await params;
  if (!hasLocale(routing.locales, locale) || !z.uuid().safeParse(productId).success) notFound();

  const { membership, access, repository } = await requireStockPage(locale, dashboardRoutes.stock);
  if (access.state === "locked") return <StockUpgradeCard locale={locale} />;
  // Costs are in the batches: Staff never open this page.
  if (membership.role === "staff") notFound();

  const supabase = await createSupabaseServerClient();
  const businessId = membership.business.id;
  const [t, products, batches, history, suppliers] = await Promise.all([
    getTranslations({ locale, namespace: "stock" }),
    new ProductRepository(supabase).list(businessId),
    repository.batches(productId),
    repository.history(productId),
    repository.suppliers(businessId),
  ]);
  const product = products.find((candidate) => candidate.id === productId);
  if (!product) notFound();

  return (
    <>
      <Link
        href={dashboardRoutes.stock}
        className="-ml-2 inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeftIcon aria-hidden="true" className="size-4" />
        {t("backToStock")}
      </Link>
      <h1 className="mt-2 mb-5 text-2xl font-semibold tracking-tight text-balance">{product.name}</h1>
      <CurrencyProvider currency={membership.business.currency}>
        <ProductStockView
          product={{ id: product.id, name: product.name, unit: product.unit, looseUnit: product.looseUnit, packSize: product.packSize }}
          batches={batches}
          movements={history.movements}
          correctedIds={[...history.correctedIds]}
          suppliers={suppliers}
          settings={access.settings}
          today={utcIsoDate()}
          canManage={membership.role === "owner"}
          canAddStock={access.canAddStock}
        />
      </CurrencyProvider>
    </>
  );
}
