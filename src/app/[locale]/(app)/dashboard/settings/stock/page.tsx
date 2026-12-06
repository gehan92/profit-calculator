import { ArrowLeftIcon } from "lucide-react";
import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { StockSettingsForm } from "@/components/stock/stock-settings-form";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { requireDashboardPage } from "@/lib/auth/dashboard-access";
import { getFeatureInput } from "@/lib/features";
import { dashboardRoutes } from "@/lib/roles";
import { parseStockChoices, resolveStockSettings } from "@/lib/stock/stock-settings";
import { STOCK_SWITCH } from "@/lib/stock/stock-switches";

export async function generateMetadata({ params }: PageProps<"/[locale]/dashboard/settings/stock">): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};

  const t = await getTranslations({ locale, namespace: "stock.settings" });
  return { title: t("title"), robots: { index: false, follow: false } };
}

/** /[locale]/dashboard/settings/stock — Settings → Stock: which stock features this shop uses. Owner only. */
export default function StockSettingsPage({ params }: PageProps<"/[locale]/dashboard/settings/stock">) {
  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-6 sm:px-6 sm:py-8">
      <Suspense fallback={<Skeleton aria-hidden="true" className="h-96 w-full rounded-2xl" />}>
        <StockSettingsContent params={params} />
      </Suspense>
    </div>
  );
}

async function StockSettingsContent({ params }: Pick<PageProps<"/[locale]/dashboard/settings/stock">, "params">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();

  const { membership } = await requireDashboardPage(locale, dashboardRoutes.stockSettings);
  // The admin's switch is off for everybody: the page does not exist.
  const { flags } = await getFeatureInput(locale);
  const stockSwitch = flags.find((flag) => flag.key === STOCK_SWITCH);
  if (!stockSwitch || stockSwitch.status === "off") notFound();

  const t = await getTranslations({ locale, namespace: "stock.settings" });
  const settings = resolveStockSettings(membership.business.business_type, parseStockChoices(membership.business.stock_settings));

  return (
    <>
      <Link
        href={dashboardRoutes.settings}
        className="-ml-2 inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeftIcon aria-hidden="true" className="size-4" />
        {t("back")}
      </Link>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight">{t("title")}</h1>
      <p className="mt-1 mb-5 text-pretty text-muted-foreground">{t("subtitle")}</p>
      <StockSettingsForm initial={settings} />
    </>
  );
}
