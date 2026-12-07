import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { FeedbackFormSkeleton, WhatsAppHelp } from "@/components/feedback/feedback-extras";
import { FeedbackForm } from "@/components/feedback/feedback-form";
import { routing } from "@/i18n/routing";

export async function generateMetadata({ params }: PageProps<"/[locale]/feedback">): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};

  const t = await getTranslations({ locale, namespace: "feedback" });
  // Nothing here for search engines.
  return { title: t("metaTitle"), robots: { index: false, follow: true } };
}

/**
 * /[locale]/feedback (Part D2 "Feedback", Part F2 folder structure): a message,
 * an optional contact and, when the Admin has set a number, a WhatsApp support
 * button. Open to everyone.
 */
export default async function FeedbackPage() {
  const t = await getTranslations("feedback");

  return (
    <div className="mx-auto w-full max-w-xl px-4 py-10 sm:py-16">
      <div className="mb-8 space-y-2">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl text-balance">{t("title")}</h1>
        <p className="text-pretty text-muted-foreground">{t("intro")}</p>
      </div>

      {/* The form reads ?from= (the page the person came from), so it streams in. */}
      <Suspense fallback={<FeedbackFormSkeleton />}>
        <FeedbackForm />
      </Suspense>

      <Suspense fallback={null}>
        <WhatsAppHelp className="mt-10" />
      </Suspense>
    </div>
  );
}
