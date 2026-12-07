import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CalculatorWorkspace } from "@/components/dashboard/calculator-workspace";
import { Skeleton } from "@/components/ui/skeleton";
import { CALCULATORS, calculatorFromSlug } from "@/config/calculators";
import { routing } from "@/i18n/routing";

/** Naming the tools here lets each screen be prepared ahead; any other word ends in "not found". */
export function generateStaticParams() {
  return CALCULATORS.map((calculator) => ({ tool: calculator.href.slice(1) }));
}

export async function generateMetadata({ params }: PageProps<"/[locale]/dashboard/calculators/[tool]">): Promise<Metadata> {
  const { locale, tool } = await params;
  const calculator = calculatorFromSlug(tool);
  if (!hasLocale(routing.locales, locale) || !calculator) return {};

  const t = await getTranslations({ locale, namespace: "calc" });
  return { title: t(`${calculator.id}.title`), robots: { index: false, follow: false } };
}

/** /[locale]/dashboard/calculators/[tool]: one calculator, still inside the dashboard. */
export default function CalculatorToolPage({ params }: PageProps<"/[locale]/dashboard/calculators/[tool]">) {
  return (
    <div className="w-full px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <Suspense fallback={<Skeleton aria-hidden="true" className="h-[40rem] w-full rounded-2xl" />}>
        <Content params={params} />
      </Suspense>
    </div>
  );
}

async function Content({ params }: Pick<PageProps<"/[locale]/dashboard/calculators/[tool]">, "params">) {
  const { locale, tool } = await params;
  const calculator = calculatorFromSlug(tool);
  if (!hasLocale(routing.locales, locale) || !calculator) notFound();

  return <CalculatorWorkspace locale={locale} selected={calculator.id} />;
}
