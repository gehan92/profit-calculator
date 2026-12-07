import { ArrowLeftIcon, ChevronRightIcon, LightbulbIcon } from "lucide-react";
import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { dashboardRoutes } from "@/lib/roles";
import { STOCK_HELP_TOPICS, helpPath, helpTopicAfter, helpTopicFromSlug } from "@/lib/stock/stock-help";
import { requireStockPage } from "@/lib/stock/stock-page";

/** The 8 topics, so the pages can be prepared ahead; any other word is "not found". */
export function generateStaticParams() {
  return STOCK_HELP_TOPICS.map((topic) => ({ topic: topic.slug }));
}

export async function generateMetadata({ params }: PageProps<"/[locale]/dashboard/stock/help/[topic]">): Promise<Metadata> {
  const { locale, topic: slug } = await params;
  const topic = helpTopicFromSlug(slug);
  if (!hasLocale(routing.locales, locale) || !topic) return {};

  const t = await getTranslations({ locale, namespace: "stock.help" });
  return { title: t(`topics.${topic.id}.title`), robots: { index: false, follow: false } };
}

/**
 * /[locale]/dashboard/stock/help/[topic] — one help page: a few numbered steps and a tip, in the
 * reader's language (spec D11 "Help pages"). Everybody who may open Stock can read it.
 */
export default function StockHelpTopicPage({ params }: PageProps<"/[locale]/dashboard/stock/help/[topic]">) {
  return (
    <div className="w-full px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <Suspense fallback={<TopicSkeleton />}>
        <StockHelpTopicContent params={params} />
      </Suspense>
    </div>
  );
}

async function StockHelpTopicContent({ params }: Pick<PageProps<"/[locale]/dashboard/stock/help/[topic]">, "params">) {
  const { locale, topic: slug } = await params;
  const topic = helpTopicFromSlug(slug);
  if (!hasLocale(routing.locales, locale) || !topic) notFound();

  await requireStockPage(locale, dashboardRoutes.stockHelp);
  const t = await getTranslations({ locale, namespace: "stock.help" });
  const steps = t.raw(`topics.${topic.id}.steps`) as string[];
  const next = helpTopicAfter(topic.id);

  return (
    <article className="space-y-5">
      <div>
        <Link href={dashboardRoutes.stockHelp} className="inline-flex items-center gap-1 text-sm text-muted-foreground underline-offset-4 hover:underline">
          <ArrowLeftIcon aria-hidden="true" className="size-4 rtl:rotate-180" />
          {t("back")}
        </Link>
        <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl text-balance">{t(`topics.${topic.id}.title`)}</h1>
        <p className="mt-1 text-pretty text-muted-foreground">{t(`topics.${topic.id}.summary`)}</p>
      </div>

      {/* The steps, with the tip and the next guide beside them on wide screens. */}
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_22rem] xl:items-start">
      <ol className="min-w-0 space-y-3">
        {steps.map((step, index) => (
          <li key={index} className="flex gap-3 rounded-2xl border bg-card p-4">
            <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">
              {index + 1}
            </span>
            <p className="min-w-0 flex-1 pt-0.5 text-pretty">{step}</p>
          </li>
        ))}
      </ol>

      <div className="min-w-0 space-y-5">
      <aside className="flex gap-3 rounded-2xl bg-primary-soft p-4 text-primary">
        <LightbulbIcon aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
        <div className="min-w-0">
          <h2 className="text-sm font-semibold">{t("tipTitle")}</h2>
          <p className="mt-1 text-pretty">{t(`topics.${topic.id}.tip`)}</p>
        </div>
      </aside>

      {next && (
        <Link href={helpPath(next)} className="flex min-h-14 items-center justify-between gap-3 rounded-2xl border bg-card px-4 py-3 font-medium transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:outline-none">
          <span className="min-w-0 text-pretty">{t("nextGuide", { title: t(`topics.${next.id}.title`) })}</span>
          <ChevronRightIcon aria-hidden="true" className="size-5 shrink-0 rtl:rotate-180" />
        </Link>
      )}
      </div>
      </div>
    </article>
  );
}

function TopicSkeleton() {
  return (
    <div className="space-y-5" aria-hidden="true">
      <Skeleton className="h-8 w-56" />
      <Skeleton className="h-20 w-full rounded-2xl" />
      <Skeleton className="h-20 w-full rounded-2xl" />
      <Skeleton className="h-20 w-full rounded-2xl" />
    </div>
  );
}
