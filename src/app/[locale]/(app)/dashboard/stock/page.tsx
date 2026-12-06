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
import { dashboardRoutes } from "@/lib/roles";
import { requireStockPage } from "@/lib/stock/stock-page";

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
    <div className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6 sm:py-8">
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
  const [t, levels, values] = await Promise.all([
    getTranslations({ locale, namespace: "stock" }),
    repository.levels(businessId),
    // Staff get an empty list here: the database never gives them costs.
    repository.values(businessId),
  ]);
  const canSeeCosts = membership.role !== "staff";

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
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
