import type { MetadataRoute } from "next";
import { CALCULATORS } from "@/config/calculators";
import { getVisibleCalculators } from "@/config/calculators.server";
import { absoluteUrl, publicRoutes } from "@/config/site";
import { DEFAULT_LOCALE, LOCALES } from "@/i18n/config";

/**
 * /sitemap.xml (Part F4.5): every public page in all three languages,
 * each with links to its other language versions.
 *
 * Add a page here only once it exists. Login, feedback and the paused / offline
 * screens are left out on purpose: they have nothing for a search engine.
 * A calculator behind an admin switch is listed only while the switch is On (D1.1).
 */
const TEXT_PAGES: string[] = [publicRoutes.about, publicRoutes.privacy, publicRoutes.terms];

function priorityOf(path: string): number {
  if (path === publicRoutes.home) return 1;
  return TEXT_PAGES.includes(path) ? 0.4 : 0.8;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // Which calculators are On, in each language (a switch can be limited to some languages).
  const visibleHrefs = new Map(
    await Promise.all(
      LOCALES.map(async (locale) => [locale, new Set<string>((await getVisibleCalculators(locale)).map((item) => item.href))] as const),
    ),
  );
  const candidates: string[] = [publicRoutes.home, ...CALCULATORS.map((item) => item.href), ...TEXT_PAGES];

  return candidates.flatMap((path) => {
    // Home and the text pages exist in every language; a calculator only where its switch is On.
    const isCalculator = CALCULATORS.some((item) => item.href === path);
    const locales = LOCALES.filter((locale) => !isCalculator || visibleHrefs.get(locale)?.has(path));
    if (locales.length === 0) return [];

    const languages: Record<string, string> = Object.fromEntries(
      locales.map((locale) => [locale, absoluteUrl(locale, path)]),
    );
    if (locales.includes(DEFAULT_LOCALE)) languages["x-default"] = absoluteUrl(DEFAULT_LOCALE, path);

    return locales.map((locale) => ({
      url: absoluteUrl(locale, path),
      changeFrequency: "monthly" as const,
      priority: priorityOf(path),
      alternates: { languages },
    }));
  });
}
