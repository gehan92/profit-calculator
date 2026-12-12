import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { publicRoutes } from "@/config/site";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { HeaderAccount, HeaderAccountSkeleton } from "./header-account";
import { LanguageSwitcher } from "./language-switcher";
import { Logo } from "./logo";

/**
 * Top bar (Part C1): Logo · Calculators · Language · Log in / My shop,
 * plus the "My Business (try)" link. Logged-in roles get their own
 * navigation from the dashboard layout (Day 8).
 */
export async function SiteHeader() {
  const t = await getTranslations("nav");

  return (
    <header className="sticky top-0 z-40 border-b bg-card/90 backdrop-blur supports-backdrop-filter:bg-card/75">
      <div className="mx-auto flex h-16 max-w-page items-center gap-2 px-3 sm:gap-3 sm:px-6 lg:px-8">
        <Logo compactOnMobile />

        <nav aria-label={t("mainMenu")} className="ml-4 hidden items-center gap-1 lg:flex">
          <HeaderLink href="/#calculators">{t("calculators")}</HeaderLink>
          {/* Only from 1280px: the long Sinhala and Tamil words do not fit beside the buttons on a 1024px laptop. */}
          <HeaderLink href={publicRoutes.tryMyBusiness} className="hidden xl:block">
            {t("tryMyBusiness")}
          </HeaderLink>
        </nav>

        <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
          <LanguageSwitcher compactOnMobile />
          <Suspense fallback={<HeaderAccountSkeleton />}>
            <HeaderAccount />
          </Suspense>
        </div>
      </div>
    </header>
  );
}

function HeaderLink({
  href,
  className,
  children,
}: {
  href: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "rounded-lg px-3 py-2 text-sm font-medium whitespace-nowrap text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
        className,
      )}
    >
      {children}
    </Link>
  );
}
