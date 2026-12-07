import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CalculatorWorkspace } from "@/components/dashboard/calculator-workspace";
import { Skeleton } from "@/components/ui/skeleton";
import { routing } from "@/i18n/routing";

export async function generateMetadata({ params }: PageProps<"/[locale]/dashboard/calculators">): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};

  const t = await getTranslations({ locale, namespace: "dashboard" });
  return { title: t("calculatorsTitle"), robots: { index: false, follow: false } };
}

/** /[locale]/dashboard/calculators: all the calculators inside the dashboard, the profit one open first. */
export default function CalculatorsPage({ params }: PageProps<"/[locale]/dashboard/calculators">) {
  return (
    <div className="w-full px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <Suspense fallback={<Skeleton aria-hidden="true" className="h-[40rem] w-full rounded-2xl" />}>
        <Content params={params} />
      </Suspense>
    </div>
  );
}

async function Content({ params }: Pick<PageProps<"/[locale]/dashboard/calculators">, "params">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();

  return <CalculatorWorkspace locale={locale} selected="profit" />;
}
