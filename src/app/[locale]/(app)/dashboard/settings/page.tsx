import { BoxesIcon, FileTextIcon, LogOutIcon, PackageIcon, TagsIcon, UserCogIcon } from "lucide-react";
import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { LogoutForm } from "@/components/auth/logout-form";
import { LowMarginForm } from "@/components/settings/low-margin-form";
import { ExportCard } from "@/components/settings/export-card";
import { SettingsCard } from "@/components/settings/settings-card";
import { SettingsLink } from "@/components/settings/settings-link";
import { ShopSettingsForm } from "@/components/settings/shop-settings-form";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { routing } from "@/i18n/routing";
import { ACCOUNT_PATH } from "@/lib/account/tabs";
import { requireDashboardPage } from "@/lib/auth/dashboard-access";
import { getFeatureInput, isFeatureOn } from "@/lib/features";
import { reportSwitches } from "@/lib/reports/report-access";
import { dashboardRoutes } from "@/lib/roles";
import { STOCK_SWITCH } from "@/lib/stock/stock-switches";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/dashboard/settings">): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};

  const t = await getTranslations({ locale, namespace: "settings" });
  return { title: t("title"), robots: { index: false, follow: false } };
}

/**
 * /[locale]/dashboard/settings — Settings (Part D2): the shop's name, language
 * and currency, its categories and products, the CSV download, and log out.
 * Owner only. The person's own details (support access, their data, deleting
 * the account, plan, login) are on the Account page (spec D6), open to every role.
 */
export default function SettingsPage({ params }: PageProps<"/[locale]/dashboard/settings">) {
  return (
    <div className="w-full px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <Suspense fallback={<SettingsSkeleton />}>
        <SettingsContent params={params} />
      </Suspense>
    </div>
  );
}

async function SettingsContent({ params }: Pick<PageProps<"/[locale]/dashboard/settings">, "params">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();

  const context = await requireDashboardPage(locale, dashboardRoutes.settings);
  const { user, membership } = context;
  const [t, tAccount, lowMarginOn, reports, featureInput] = await Promise.all([
    getTranslations({ locale, namespace: "settings" }),
    getTranslations({ locale, namespace: "account" }),
    isFeatureOn("low_margin_alert", locale),
    reportSwitches(context, locale),
    getFeatureInput(locale),
  ]);
  // Stock settings are only offered while the admin has not switched stock off.
  const stockSwitch = featureInput.flags.find((flag) => flag.key === STOCK_SWITCH);
  const showStockSettings = stockSwitch !== undefined && stockSwitch.status !== "off";

  return (
    <div className="grid gap-5 lg:grid-cols-2 lg:items-start 2xl:grid-cols-3">
      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl lg:col-span-2 2xl:col-span-3">{t("title")}</h1>

      <div className="min-w-0 space-y-5">
      <SettingsCard id="shop" title={t("shopTitle")}>
        <ShopSettingsForm
          initial={{ name: membership.business.name, currency: membership.business.currency }}
        />
      </SettingsCard>

      <SettingsCard id="export" title={t("exportTitle")} description={t("exportBody")}>
        <ExportCard />
      </SettingsCard>
      </div>

      <div className="min-w-0 space-y-5">
      {lowMarginOn && (
        <SettingsCard id="low-margin" title={t("lowMarginTitle")} description={t("lowMarginBody")}>
          <LowMarginForm initialPct={membership.business.low_margin_pct} />
        </SettingsCard>
      )}

      <SettingsCard id="account" title={t("accountTitle")}>
        {user.email && (
          <p className="text-sm">
            <span className="block text-muted-foreground">{tAccount("loggedInAs")}</span>
            <span className="block font-medium break-all">{user.email}</span>
          </p>
        )}
        <SettingsLink href={ACCOUNT_PATH} icon={UserCogIcon} title={t("accountPageLink")} body={t("accountPageHint")} />
        {/* A real form: logging out works even before the page's JavaScript has loaded. */}
        <LogoutForm locale={locale}>
          <Button type="submit" variant="outline" className="w-full bg-card text-base sm:w-auto sm:px-6">
            <LogOutIcon data-icon="inline-start" aria-hidden="true" />
            {tAccount("logout")}
          </Button>
        </LogoutForm>
      </SettingsCard>
      </div>

      {/* The shop's own lists (Part D8, D9). */}
      <div className="grid min-w-0 grid-cols-1 gap-4 lg:col-span-2 lg:grid-cols-2 2xl:col-span-1 2xl:grid-cols-1">
        <SettingsLink
          href={dashboardRoutes.categories}
          icon={TagsIcon}
          tone="violet"
          title={t("categoriesTitle")}
          body={t("categoriesBody")}
        />
        <SettingsLink
          href={dashboardRoutes.products}
          icon={PackageIcon}
          tone="info"
          title={t("productsTitle")}
          body={t("productsBody")}
        />
        {showStockSettings && (
          <SettingsLink
            href={dashboardRoutes.stockSettings}
            icon={BoxesIcon}
            tone="warning"
            title={t("stockTitle")}
            body={t("stockBody")}
          />
        )}
        {/* What is printed on the reports: only worth showing once a report is switched on. */}
        {reports.open.length + reports.locked.length > 0 && (
          <SettingsLink
            href={dashboardRoutes.reportDetails}
            icon={FileTextIcon}
            title={t("reportDetailsTitle")}
            body={t("reportDetailsBody")}
          />
        )}
      </div>
    </div>
  );
}

function SettingsSkeleton() {
  return (
    <div className="space-y-5" aria-hidden="true">
      <Skeleton className="h-8 w-40" />
      <Skeleton className="h-96 w-full rounded-2xl" />
      <Skeleton className="h-40 w-full rounded-2xl" />
      <Skeleton className="h-40 w-full rounded-2xl" />
    </div>
  );
}
