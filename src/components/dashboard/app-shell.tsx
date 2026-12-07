import { hasLocale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { Suspense } from "react";
import { ActivityPing } from "@/components/dashboard/activity-ping";
import { DashboardHeader } from "@/components/dashboard/dashboard-header";
import { DashboardNav } from "@/components/dashboard/dashboard-nav";
import { EntryDeleteProvider } from "@/components/dashboard/entry-delete-provider";
import { Logo } from "@/components/layout/logo";
import { OfflineStatus } from "@/components/offline/offline-status";
import { MaintenanceBanner } from "@/components/platform/maintenance-banner";
import { InstallPrompt } from "@/components/pwa/install-prompt";
import { OfflinePages } from "@/components/pwa/offline-pages";
import { Skeleton } from "@/components/ui/skeleton";
import type { AppLocale } from "@/i18n/config";
import { routing } from "@/i18n/routing";
import { getDashboardContext } from "@/lib/auth/dashboard-access";
import { dashboardRoutes, landing } from "@/lib/roles";
import { getStockAccess } from "@/lib/stock/stock-access";

/**
 * The frame around every logged-in screen (dashboard and Account): a sidebar on
 * laptops (logo and the menu), a header with the shop and the
 * account menu, and the bottom tab bar on phones (Part C1).
 *
 * Access to each screen is checked by the page itself (`requireDashboardPage`),
 * because a layout does not run again when moving between the pages inside it.
 */
export async function AppShell({ locale, children }: { locale: string; children: ReactNode }) {
  if (!hasLocale(routing.locales, locale)) notFound();
  const t = await getTranslations({ locale, namespace: "common" });

  return (
    <>
      <a
        href="#main-content"
        className="sr-only z-50 rounded-lg bg-primary px-4 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        {t("skipToContent")}
      </a>
      <div className="flex flex-1">
        {/* Laptop sidebar: logo and the menu. Phones use the bottom tabs instead. */}
        <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r bg-card lg:flex">
          <div className="flex h-16 shrink-0 items-center border-b px-5">
            {/* The logo stays inside the app: it opens the person's own first screen, never the public site. */}
            <Suspense fallback={<Logo href={dashboardRoutes.home} />}>
              <RoleLogo locale={locale} />
            </Suspense>
          </div>
          <Suspense fallback={<SidebarSkeleton />}>
            <RoleNav locale={locale} variant="sidebar" />
          </Suspense>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <DashboardHeader locale={locale} />
          {/* "Back soon" strip while the Admin has maintenance mode ON (Part C2). */}
          <Suspense fallback={null}>
            <MaintenanceBanner />
          </Suspense>
          {/* Offer to add the app to the home screen (second visit onwards, Part F4.4). */}
          <InstallPrompt />
          {/* Amber banner while offline, and the sender for records added offline. */}
          <OfflineStatus />
          {/* Marks the person as active, for the admin's "last active" column. */}
          <ActivityPing />

          {/* Room at the bottom on phones so the tab bar never covers content. */}
          {/* The provider keeps "delete with Undo" running while people move between screens. */}
          <main id="main-content" className="min-w-0 flex-1 pb-24 lg:pb-12">
            <EntryDeleteProvider>{children}</EntryDeleteProvider>
          </main>
        </div>
      </div>

      <Suspense fallback={null}>
        <RoleNav locale={locale} variant="tabs" />
      </Suspense>

      {/* Saved for offline use soon after the page loads, so the app can be opened and used without internet. */}
      <OfflinePages group="dashboard" urls={[`/${locale}/dashboard`, `/${locale}/dashboard/add`, `/${locale}/dashboard/calculators`]} />
    </>
  );
}

async function RoleNav({ locale, variant }: { locale: AppLocale; variant: "tabs" | "sidebar" }) {
  const { membership } = await getDashboardContext(locale);
  // The menu must still work if the stock check fails: then it simply has no Stock item.
  const showStock = await getStockAccess(locale).then(
    (access) => access.state !== "off",
    () => false,
  );
  return <DashboardNav role={membership.role} variant={variant} showStock={showStock} />;
}

async function RoleLogo({ locale, ...props }: { locale: AppLocale; compactOnMobile?: boolean; className?: string }) {
  const { membership } = await getDashboardContext(locale);
  return <Logo href={landing(membership.role)} {...props} />;
}

function SidebarSkeleton() {
  return (
    <div className="space-y-2 px-3 py-4" aria-hidden="true">
      {Array.from({ length: 6 }, (_, index) => (
        <Skeleton key={index} className="h-11 rounded-xl" />
      ))}
    </div>
  );
}
