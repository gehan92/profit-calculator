import { ArrowLeftIcon } from "lucide-react";
import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AddEntryPanel } from "@/components/dashboard/add-entry-panel";
import { TodayRecords } from "@/components/dashboard/today-records";
import { CurrencyProvider } from "@/components/currency-context";
import { ShopCatalogProvider } from "@/components/shop-catalog-context";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { requireDashboardPage } from "@/lib/auth/dashboard-access";
import { addDays, utcIsoDate } from "@/lib/dates";
import type { EntryType } from "@/lib/entries/entry";
import { EntryRepository } from "@/lib/entries/entry-repository";
import { dashboardRoutes } from "@/lib/roles";
import { loadShopCatalogOnce } from "@/lib/shop-catalog";
import { loadStockCatalog } from "@/lib/stock/stock-catalog";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/dashboard/add">): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};

  const t = await getTranslations({ locale, namespace: "myBusiness" });
  return { title: t("addTitle"), robots: { index: false, follow: false } };
}

/**
 * /[locale]/dashboard/add — Add entry (Part C2 wireframe, Part D2): Owner
 * and Staff. `?type=expense` opens with Expense chosen (from the home buttons).
 */
export default async function AddEntryPage({ params, searchParams }: PageProps<"/[locale]/dashboard/add">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  const [t, tBusiness] = await Promise.all([
    getTranslations({ locale, namespace: "addEntry" }),
    getTranslations({ locale, namespace: "myBusiness" }),
  ]);

  return (
    <div className="w-full px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <Link
        href={dashboardRoutes.home}
        className="-ml-2 inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeftIcon aria-hidden="true" className="size-4" />
        {t("backHome")}
      </Link>
      <h1 className="mt-2 mb-6 text-2xl font-bold tracking-tight text-balance sm:text-3xl">
        {tBusiness("addTitle")}
      </h1>

      <Suspense fallback={<Skeleton aria-hidden="true" className="h-[34rem] w-full rounded-2xl" />}>
        <AddEntryContent locale={locale} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function AddEntryContent({
  locale,
  searchParams,
}: {
  locale: (typeof routing.locales)[number];
  searchParams: PageProps<"/[locale]/dashboard/add">["searchParams"];
}) {
  const { membership } = await requireDashboardPage(locale, dashboardRoutes.add);
  const { type } = await searchParams;
  const initialType: EntryType = type === "expense" ? "expense" : "income";

  const supabase = await createSupabaseServerClient();
  const [catalog, stock, recent] = await Promise.all([
    loadShopCatalogOnce(supabase, membership.business.id, membership.role === "staff"),
    // What is on the shelf, so a sale of a counted product shows what is left and takes it off.
    loadStockCatalog(locale, membership.business.id, true),
    // For "Today's records" beside the form (the phone may be a day ahead or behind). The form works without them.
    new EntryRepository(supabase).listSince(membership.business.id, addDays(utcIsoDate(), -1)).catch(() => []),
  ]);

  // `key`: the two home buttons open the same page; start fresh for each type.
  return (
    <CurrencyProvider currency={membership.business.currency}>
      <ShopCatalogProvider categories={catalog.categories} products={catalog.products} stock={stock}>
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem] xl:items-start 2xl:grid-cols-[minmax(0,1fr)_28rem]">
          <div className="@container min-w-0 rounded-2xl border bg-card p-5 sm:p-6">
            <AddEntryPanel key={initialType} role={membership.role} initialType={initialType} />
          </div>
          <TodayRecords entries={recent} />
        </div>
      </ShopCatalogProvider>
    </CurrencyProvider>
  );
}
