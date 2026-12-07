import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { FeedbackFormSkeleton, WhatsAppHelp } from "@/components/feedback/feedback-extras";
import { FeedbackForm } from "@/components/feedback/feedback-form";
import { PageHeader } from "@/components/ui/page-header";
import { routing } from "@/i18n/routing";
import { requireDashboardPage } from "@/lib/auth/dashboard-access";
import { dashboardRoutes } from "@/lib/roles";

export async function generateMetadata({ params }: PageProps<"/[locale]/dashboard/feedback">): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};

  const t = await getTranslations({ locale, namespace: "feedback" });
  return { title: t("metaTitle"), robots: { index: false, follow: false } };
}

/** /[locale]/dashboard/feedback: the same feedback form, without leaving the dashboard. */
export default function DashboardFeedbackPage({ params }: PageProps<"/[locale]/dashboard/feedback">) {
  return (
    <div className="w-full px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <Suspense fallback={<FeedbackFormSkeleton />}>
        <Content params={params} />
      </Suspense>
    </div>
  );
}

async function Content({ params }: Pick<PageProps<"/[locale]/dashboard/feedback">, "params">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();

  await requireDashboardPage(locale, dashboardRoutes.feedback);
  const t = await getTranslations({ locale, namespace: "feedback" });

  return (
    <>
      <PageHeader title={t("title")} description={t("intro")} />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem] xl:items-start">
        <div className="rounded-2xl border bg-card p-5 sm:p-6">
          {/* The form reads ?from= (the page the person came from), so it streams in. */}
          <Suspense fallback={<FeedbackFormSkeleton />}>
            <FeedbackForm />
          </Suspense>
        </div>
        <Suspense fallback={null}>
          <WhatsAppHelp />
        </Suspense>
      </div>
    </>
  );
}
