import { ChevronLeftIcon } from "lucide-react";
import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ReportDetailsForm } from "@/components/settings/report-details-form";
import { ReportLogoForm } from "@/components/settings/report-logo-form";
import { SettingsCard } from "@/components/settings/settings-card";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { requireDashboardPage } from "@/lib/auth/dashboard-access";
import { ReportLogoStore } from "@/lib/reports/report-logo";
import { ReportRepository } from "@/lib/reports/report-repository";
import { planIncludes } from "@/lib/reports/report-switches";
import { dashboardRoutes } from "@/lib/roles";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/dashboard/settings/reports">): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};

  const t = await getTranslations({ locale, namespace: "reportSettings" });
  return { title: t("title"), robots: { index: false, follow: false } };
}

/**
 * /[locale]/dashboard/settings/reports — Settings → Report details (spec D10):
 * what is printed at the top of the reports and the first month of the tax
 * year. Owner only.
 */
export default function ReportSettingsPage({ params }: PageProps<"/[locale]/dashboard/settings/reports">) {
  return (
    <div className="w-full px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <Suspense fallback={<ReportSettingsSkeleton />}>
        <ReportSettingsContent params={params} />
      </Suspense>
    </div>
  );
}

async function ReportSettingsContent({ params }: Pick<PageProps<"/[locale]/dashboard/settings/reports">, "params">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();

  const { membership } = await requireDashboardPage(locale, dashboardRoutes.reportDetails);
  const [t, supabase] = await Promise.all([
    getTranslations({ locale, namespace: "reportSettings" }),
    createSupabaseServerClient(),
  ]);
  const reports = new ReportRepository(supabase);
  const settings = await reports.settings(membership.business.id);
  // The logo is a Pro feature: a shop that left Pro keeps the file, but it is not printed and cannot be changed.
  const [tier, logo] = await Promise.all([
    reports.shopTier(membership.business.id),
    new ReportLogoStore(supabase).dataUrl(settings.logoPath),
  ]);

  return (
    <div className="space-y-5">
      <Link
        href={dashboardRoutes.settings}
        className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-primary hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        <ChevronLeftIcon aria-hidden="true" className="size-4 rtl:rotate-180" />
        {t("back")}
      </Link>
      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{t("title")}</h1>
      <div className="grid gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] xl:items-start">
      <SettingsCard id="report-details" title={t("title")} description={t("intro")}>
        <ReportDetailsForm initial={settings.details} initialYearStartMonth={settings.yearStartMonth} />
      </SettingsCard>
      <SettingsCard id="report-logo" title={t("logo.title")} description={t("logo.intro")}>
        <ReportLogoForm logo={logo} canUseLogo={planIncludes(tier, "pro")} />
      </SettingsCard>
      </div>
    </div>
  );
}

function ReportSettingsSkeleton() {
  return (
    <div className="space-y-5" aria-hidden="true">
      <Skeleton className="h-6 w-24" />
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-[34rem] w-full rounded-2xl" />
      <Skeleton className="h-64 w-full rounded-2xl" />
    </div>
  );
}
