import { StoreIcon } from "lucide-react";
import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { WelcomeForm } from "@/components/auth/welcome-form";
import { SignupTracker } from "@/components/dashboard/signup-tracker";
import { SplitPage } from "@/components/layout/split-page";
import { Skeleton } from "@/components/ui/skeleton";
import { routing } from "@/i18n/routing";
import { ProfileRepository } from "@/lib/account/profile-repository";
import { getDashboardContext } from "@/lib/auth/dashboard-access";
import { dashboardPath } from "@/lib/auth/routes";
import { businessTypeOrDefault } from "@/lib/business/business-types";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/welcome">): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};

  const t = await getTranslations({ locale, namespace: "welcome" });
  // Private: only the person who has just logged in sees it.
  return { title: t("metaTitle"), robots: { index: false, follow: false } };
}

/**
 * /[locale]/welcome (Part C1.7 "Set up your shop"): shown once after the first
 * login. Shop name, business type, currency and language, then Start; or skip.
 * Only an Owner sets up a shop (Staff and Viewers join one by invite), and
 * guests are sent to log in by the proxy.
 */
export default function WelcomePage({ params, searchParams }: PageProps<"/[locale]/welcome">) {
  return (
    <Suspense fallback={<WelcomeSkeleton />}>
      <WelcomeContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function WelcomeContent({ params, searchParams }: PageProps<"/[locale]/welcome">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();

  const { user, membership } = await getDashboardContext(locale);
  if (membership.role !== "owner") redirect(dashboardPath(locale));
  // The currency the person chose on their Account page (Language & region) comes pre-selected.
  const { defaultCurrency } = await new ProfileRepository(await createSupabaseServerClient()).getAccountProfile(user.id);

  const [t, defaultNames, query] = await Promise.all([
    getTranslations("welcome"),
    Promise.all(
      routing.locales.map(async (code) => (await getTranslations({ locale: code, namespace: "dashboard" }))("defaultShopName")),
    ),
    searchParams,
  ]);
  const { business } = membership;
  const method = query.method === "google" || query.method === "email" ? query.method : null;
  // The name made at first login ("My Shop", in any language) is a placeholder, not an answer.
  const name = defaultNames.includes(business.name) ? "" : business.name;

  return (
    <>
      {method && <SignupTracker method={method} />}
      <SplitPage icon={StoreIcon} title={t("title")} intro={t("subtitle")}>
        <div className="rounded-2xl border bg-card p-6 shadow-card sm:p-8">
          <WelcomeForm
            initial={{
              name,
              businessType: businessTypeOrDefault(business.business_type),
              currency: defaultCurrency ?? business.currency,
            }}
          />
        </div>
      </SplitPage>
    </>
  );
}

/** Same two parts as the page (header panel, then the card), so nothing jumps when it loads. */
function WelcomeSkeleton() {
  return (
    <div
      className="mx-auto grid w-full max-w-page gap-6 px-4 py-8 sm:px-6 sm:py-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:items-start lg:gap-10 lg:px-8 lg:py-16"
      aria-hidden="true"
    >
      <Skeleton className="h-40 w-full rounded-3xl lg:h-72" />
      <div className="space-y-5 rounded-2xl border bg-card p-6 sm:p-8">
        <Skeleton className="h-14 w-full rounded-xl" />
        <Skeleton className="h-52 w-full rounded-xl" />
        <Skeleton className="h-14 w-full rounded-xl" />
        <Skeleton className="h-12 w-full rounded-lg" />
      </div>
    </div>
  );
}
