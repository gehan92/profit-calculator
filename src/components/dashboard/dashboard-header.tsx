import { getTranslations } from "next-intl/server";
import { StoreIcon } from "lucide-react";
import { Suspense } from "react";
import { LanguageSwitcher } from "@/components/layout/language-switcher";
import { Logo } from "@/components/layout/logo";
import { IconBox } from "@/components/ui/icon-box";
import { Skeleton } from "@/components/ui/skeleton";
import type { AppLocale } from "@/i18n/config";
import { getPlatformContext } from "@/lib/admin/admin-guard";
import { isTeamRole } from "@/lib/admin/admin-roles";
import { getDashboardContext } from "@/lib/auth/dashboard-access";
import { canOpen, dashboardRoutes } from "@/lib/roles";
import { AccountMenu } from "./account-menu";

/**
 * Header for logged-in screens (Part C1.2): shop name, a role badge for
 * Staff and Viewers (Part E3 "RoleBadge"), the language switch and the
 * account menu. Only the shop part waits for the database; the rest is
 * ready at once.
 */
export function DashboardHeader({ locale }: { locale: AppLocale }) {
  return (
    <header className="sticky top-0 z-40 border-b bg-card/90 backdrop-blur supports-backdrop-filter:bg-card/80">
      <div className="flex h-16 items-center gap-3 px-4 sm:px-6 lg:px-8">
        {/* The logo lives in the sidebar on laptops. */}
        <Logo compactOnMobile className="lg:hidden" href={dashboardRoutes.home} />
        <Suspense fallback={<ShopSkeleton />}>
          <ShopAndAccount locale={locale} />
        </Suspense>
      </div>
    </header>
  );
}

async function ShopAndAccount({ locale }: { locale: AppLocale }) {
  const [{ user, membership }, t, platform] = await Promise.all([
    getDashboardContext(locale),
    getTranslations("roleBadge"),
    getPlatformContext(),
  ]);
  const { role, business } = membership;

  return (
    <>
      <div className="flex min-w-0 flex-1 items-center gap-3 sm:border-l sm:pl-4 lg:border-l-0 lg:pl-0">
        <IconBox icon={StoreIcon} tone="brand" className="hidden lg:flex" />
        <div className="min-w-0">
          <p className="truncate leading-tight font-semibold">{business.name}</p>
          {role !== "owner" && (
            <p className="truncate text-xs font-medium text-muted-foreground">
              {role === "staff" ? t("staff") : t("viewer")}
            </p>
          )}
        </div>
      </div>
      <LanguageSwitcher />
      <AccountMenu
        email={user.email}
        showSettings={canOpen(role, dashboardRoutes.settings)}
        showAdmin={platform !== null && isTeamRole(platform.role)}
      />
    </>
  );
}

function ShopSkeleton() {
  return (
    <>
      <div className="min-w-0 flex-1 sm:border-l sm:pl-4">
        <Skeleton className="h-5 w-28" />
      </div>
      <LanguageSwitcher />
      <Skeleton aria-hidden="true" className="size-10 rounded-full" />
    </>
  );
}
