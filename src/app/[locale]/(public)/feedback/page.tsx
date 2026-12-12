import { MessageCircleIcon } from "lucide-react";
import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { FeedbackFormSkeleton, WhatsAppHelp } from "@/components/feedback/feedback-extras";
import { FeedbackForm } from "@/components/feedback/feedback-form";
import { SplitPage } from "@/components/layout/split-page";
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
  const [t, tFooter] = await Promise.all([getTranslations("feedback"), getTranslations("footer")]);

  return (
    <SplitPage
      icon={MessageCircleIcon}
      eyebrow={tFooter("feedback")}
      title={t("title")}
      intro={t("intro")}
      aside={
        <Suspense fallback={null}>
          <WhatsAppHelp className="mt-8" />
        </Suspense>
      }
    >
      <div className="rounded-2xl border bg-card p-6 shadow-card sm:p-8">
        {/* The form reads ?from= (the page the person came from), so it streams in. */}
        <Suspense fallback={<FeedbackFormSkeleton />}>
          <FeedbackForm />
        </Suspense>
      </div>
    </SplitPage>
  );
}
