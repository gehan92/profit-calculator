import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { publicRoutes } from "@/config/site";
import { routing } from "@/i18n/routing";
import { pageMetadata } from "@/lib/seo";
import { AboutContent } from "./about-content";
import { PolicyContent } from "./policy-content";

/** The three text pages (Part C1.1 "About, Privacy", Part F5 "Privacy"). */
export type LegalPageId = "about" | "privacy" | "terms";

const PAGE_PATHS = {
  about: publicRoutes.about,
  privacy: publicRoutes.privacy,
  terms: publicRoutes.terms,
} as const satisfies Record<LegalPageId, string>;

/**
 * Title, description, language links and share preview of a text page, in the
 * page's language. Usage: `export const generateMetadata = legalMetadata("privacy");`
 */
export function legalMetadata(id: LegalPageId) {
  return async function generateMetadata({
    params,
  }: {
    params: Promise<{ locale: string }>;
  }): Promise<Metadata> {
    const { locale } = await params;
    if (!hasLocale(routing.locales, locale)) return {};

    const t = await getTranslations({ locale });
    return pageMetadata({
      locale,
      path: PAGE_PATHS[id],
      title: t(`${id}.metaTitle`),
      description: t(`${id}.metaDescription`),
      siteName: t("common.appName"),
    });
  };
}

/**
 * About, Privacy policy and Terms of use. The words live in the message files so
 * Sinhala and Tamil can be checked by a native speaker; About is laid out as a
 * short story with cards, Privacy and Terms as a numbered document.
 */
export function LegalPage({ id }: { id: LegalPageId }) {
  return (
    <article className="mx-auto w-full max-w-page px-4 py-8 sm:px-6 sm:py-12 lg:px-8 lg:py-16">
      {id === "about" ? <AboutContent /> : <PolicyContent id={id} />}
    </article>
  );
}
