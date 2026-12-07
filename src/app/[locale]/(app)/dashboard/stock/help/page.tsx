import { ChevronRightIcon } from "lucide-react";
import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { dashboardRoutes } from "@/lib/roles";
import { STOCK_HELP_TOPICS, helpPath } from "@/lib/stock/stock-help";
import { requireStockPage } from "@/lib/stock/stock-page";

export async function generateMetadata({ params }: PageProps<"/[locale]/dashboard/stock/help">): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};

  const t = await getTranslations({ locale, namespace: "stock.help" });
  return { title: t("title"), robots: { index: false, follow: false } };
}

/**
 * /[locale]/dashboard/stock/help — the stock guide (spec D11 "Help pages"): 8 short pages,
 * one for each thing a shop does with stock. Everybody who may open Stock can read them.
 */
export default function StockHelpPage({ params }: PageProps<"/[locale]/dashboard/stock/help">) {
  return (
    <div className="w-full px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <Suspense fallback={<HelpSkeleton />}>
        <StockHelpContent params={params} />
      </Suspense>
    </div>
  );
}

async function StockHelpContent({ params }: Pick<PageProps<"/[locale]/dashboard/stock/help">, "params">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();

  await requireStockPage(locale, dashboardRoutes.stockHelp);
  const [t, tStock] = await Promise.all([getTranslations({ locale, namespace: "stock.help" }), getTranslations({ locale, namespace: "stock" })]);

  return (
    <div className="space-y-5">
      <div>
        <Link href={dashboardRoutes.stock} className="text-sm text-muted-foreground underline-offset-4 hover:underline">
          {tStock("backToStock")}
        </Link>
        <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">{t("title")}</h1>
        <p className="mt-1 text-pretty text-muted-foreground">{t("subtitle")}</p>
      </div>

      <ol className="grid gap-3 lg:grid-cols-2 2xl:grid-cols-4">
        {STOCK_HELP_TOPICS.map((topic, index) => (
          <li key={topic.id}>
            <Link href={helpPath(topic)} className="flex h-full min-h-16 items-center gap-3 rounded-2xl border bg-card px-4 py-3 transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:outline-none">
              <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary-soft text-sm font-semibold text-primary">
                {index + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-medium text-pretty">{t(`topics.${topic.id}.title`)}</span>
                <span className="block text-sm text-pretty text-muted-foreground">{t(`topics.${topic.id}.summary`)}</span>
              </span>
              <ChevronRightIcon aria-hidden="true" className="size-5 shrink-0 text-muted-foreground rtl:rotate-180" />
            </Link>
          </li>
        ))}
      </ol>
    </div>
  );
}

function HelpSkeleton() {
  return (
    <div className="space-y-5" aria-hidden="true">
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-16 w-full rounded-2xl" />
      <Skeleton className="h-16 w-full rounded-2xl" />
      <Skeleton className="h-16 w-full rounded-2xl" />
    </div>
  );
}
