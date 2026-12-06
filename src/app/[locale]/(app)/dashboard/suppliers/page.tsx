import { ArrowLeftIcon } from "lucide-react";
import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CurrencyProvider } from "@/components/currency-context";
import { StockUpgradeCard } from "@/components/stock/stock-upgrade-card";
import { SuppliersView } from "@/components/stock/suppliers-view";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { utcIsoDate } from "@/lib/dates";
import { dashboardRoutes } from "@/lib/roles";
import { requireStockPage } from "@/lib/stock/stock-page";

export async function generateMetadata({ params }: PageProps<"/[locale]/dashboard/suppliers">): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};

  const t = await getTranslations({ locale, namespace: "stock.suppliers" });
  return { title: t("title"), robots: { index: false, follow: false } };
}

/** /[locale]/dashboard/suppliers — the Supplier book: who the shop buys from and what each is owed. Owner and Viewer. */
export default function SuppliersPage({ params }: PageProps<"/[locale]/dashboard/suppliers">) {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6 sm:py-8">
      <Suspense fallback={<Skeleton aria-hidden="true" className="h-96 w-full rounded-2xl" />}>
        <SuppliersContent params={params} />
      </Suspense>
    </div>
  );
}

async function SuppliersContent({ params }: Pick<PageProps<"/[locale]/dashboard/suppliers">, "params">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();

  const { membership, access, repository } = await requireStockPage(locale, dashboardRoutes.suppliers);
  if (access.state === "locked") return <StockUpgradeCard locale={locale} />;

  const businessId = membership.business.id;
  const [t, tStock, balances, suppliers] = await Promise.all([
    getTranslations({ locale, namespace: "stock.suppliers" }),
    getTranslations({ locale, namespace: "stock" }),
    repository.balances(businessId),
    repository.suppliers(businessId),
  ]);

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
        <SuppliersView balances={balances} suppliers={suppliers} today={utcIsoDate()} canManage={membership.role === "owner"} />
      </CurrencyProvider>
    </>
  );
}
