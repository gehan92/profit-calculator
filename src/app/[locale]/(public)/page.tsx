import { ArrowRightIcon, BadgeCheckIcon, LanguagesIcon, LockKeyholeIcon } from "lucide-react";
import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations } from "next-intl/server";
import type { CSSProperties } from "react";
import { CalculatorGrid } from "@/components/calculators/calculator-grid";
import { AudienceSection } from "@/components/home/audience-section";
import { FaqSection } from "@/components/home/faq-section";
import { FeaturesSection } from "@/components/home/features-section";
import { HeroVisual } from "@/components/home/hero-visual";
import { HowItWorks } from "@/components/home/how-it-works";
import { RecordsSection } from "@/components/home/records-section";
import { Reveal } from "@/components/home/reveal";
import { RevealObserver } from "@/components/home/reveal-observer";
import { SectionHeading } from "@/components/home/section-heading";
import { StatsStrip } from "@/components/home/stats-strip";
import { Button } from "@/components/ui/button";
import { getCalculator } from "@/config/calculators";
import { publicRoutes } from "@/config/site";
import { Link } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { pageMetadata } from "@/lib/seo";

/** Home page title, description, hreflang links and share preview (Part F4.5). */
export async function generateMetadata({ params }: PageProps<"/[locale]">): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};

  const t = await getTranslations({ locale });
  return pageMetadata({
    locale,
    path: publicRoutes.home,
    title: t("metadata.title"),
    description: t("metadata.description"),
    siteName: t("common.appName"),
    absoluteTitle: true,
  });
}

/** Each hero line slides up a moment after the one before it. */
const after = (milliseconds: number): CSSProperties => ({ animationDelay: `${milliseconds}ms` });

/**
 * Public home (wireframe in Part C2): hero with a phone preview, four quick facts, the
 * free calculators, how it works, who it is for, what the app offers, the saved-records
 * pitch, a few questions, and the sign-up band. Blocks slide in as they scroll into view
 * (see `Reveal`); everything is still when the visitor asked for less motion.
 */
export default async function HomePage() {
  const t = await getTranslations("home");
  const tNav = await getTranslations("nav");

  const trustPoints = [
    { icon: LockKeyholeIcon, text: t("trustPrivate") },
    { icon: BadgeCheckIcon, text: t("trustNoAds") },
    { icon: LanguagesIcon, text: t("trustLanguages") },
  ];

  return (
    <>
      <RevealObserver />

      {/* Hero */}
      <section className="relative isolate overflow-hidden">
        <div aria-hidden="true" className="absolute inset-0 -z-10 bg-linear-to-b from-accent via-background to-background" />
        <div
          aria-hidden="true"
          className="absolute inset-0 -z-10 opacity-[0.08] [background-image:radial-gradient(var(--primary)_1px,transparent_1.5px)] [background-size:24px_24px] [mask-image:linear-gradient(to_bottom,black,transparent_75%)]"
        />
        <div
          aria-hidden="true"
          className="absolute -top-28 -left-28 -z-10 size-96 rounded-full bg-primary/15 blur-3xl motion-safe:animate-blob"
        />
        <div
          aria-hidden="true"
          className="absolute top-1/4 -right-28 -z-10 size-[26rem] rounded-full bg-sidebar-primary/20 blur-3xl motion-safe:animate-blob [animation-delay:-8s]"
        />

        <div className="mx-auto max-w-page px-4 pt-12 pb-12 sm:px-6 md:pt-20 md:pb-16 lg:px-8 xl:pt-28 xl:pb-20">
          <div className="grid items-center gap-20 md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] md:gap-12 xl:gap-20">
            <div className="space-y-6">
              <p
                className="inline-flex items-center rounded-full border border-primary/20 bg-card px-3 py-1 text-sm font-medium text-primary shadow-card motion-safe:animate-rise"
              >
                {t("badge")}
              </p>
              <h1
                className="text-[2rem] leading-[1.15] font-bold tracking-tight text-balance motion-safe:animate-rise sm:text-5xl sm:leading-[1.1] xl:text-6xl xl:leading-[1.08] 2xl:text-7xl 2xl:leading-[1.05]"
                style={after(100)}
              >
                {t("heroTitle")}
              </h1>
              <p className="max-w-xl text-lg text-pretty text-muted-foreground motion-safe:animate-rise" style={after(200)}>
                {t("heroSubtitle")}
              </p>
              <div className="flex flex-col gap-3 motion-safe:animate-rise sm:flex-row sm:flex-wrap" style={after(300)}>
                <Button asChild size="lg" className="w-full sm:w-auto">
                  <Link href={getCalculator("profit").href}>
                    {t("ctaCalculate")}
                    <ArrowRightIcon data-icon="inline-end" aria-hidden="true" />
                  </Link>
                </Button>
                <Button asChild size="lg" variant="outline" className="w-full bg-card sm:w-auto">
                  <Link href="/#calculators">{t("ctaTools")}</Link>
                </Button>
              </div>
              <ul className="flex flex-wrap gap-x-5 gap-y-2 pt-2 motion-safe:animate-rise" style={after(400)}>
                {trustPoints.map(({ icon: Icon, text }) => (
                  <li key={text} className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Icon aria-hidden="true" className="size-4 text-primary" />
                    {text}
                  </li>
                ))}
              </ul>
            </div>

            <HeroVisual />
          </div>

          <div className="mt-20 md:mt-24 xl:mt-28">
            <StatsStrip />
          </div>
        </div>
      </section>

      {/* Calculators */}
      <section id="calculators" aria-labelledby="calculators-title" className="scroll-mt-20 border-t bg-card">
        <div className="mx-auto max-w-page px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
          <SectionHeading id="calculators-title" title={t("toolsTitle")} subtitle={t("toolsSubtitle")} />
          <Reveal>
            <CalculatorGrid />
          </Reveal>
        </div>
      </section>

      <HowItWorks />
      <AudienceSection />
      <FeaturesSection />
      <RecordsSection />
      <FaqSection />

      {/* Save records: Create free account + Log in (Part C2 home wireframe, C1.7); guest mode /try stays one tap away */}
      <section className="mx-auto max-w-page px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
        <Reveal>
          <div className="relative isolate flex flex-col gap-6 overflow-hidden rounded-3xl bg-primary-deep p-8 text-primary-foreground sm:p-10 lg:flex-row lg:items-center lg:justify-between lg:p-14">
            <div
              aria-hidden="true"
              className="absolute -top-24 -right-20 -z-10 size-80 rounded-full border-[36px] border-primary-foreground/5"
            />
            <div
              aria-hidden="true"
              className="absolute -bottom-32 -left-24 -z-10 size-96 rounded-full bg-primary/30 blur-3xl motion-safe:animate-blob"
            />
            <div className="space-y-2">
              <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">{t("saveTitle")}</h2>
              <p className="max-w-lg text-primary-foreground/85">{t("saveBody")}</p>
            </div>
            <div className="flex flex-col gap-3 lg:items-end">
              {/* Stacked on a 1024px laptop: the long Tamil button words do not fit side by side beside the text. */}
              <div className="flex flex-col gap-3 sm:flex-row lg:flex-col xl:flex-row">
                <Button
                  asChild
                  size="lg"
                  variant="secondary"
                  className="h-auto min-h-12 w-full bg-card py-2 leading-tight whitespace-normal text-primary hover:bg-primary-soft sm:w-auto"
                >
                  <Link href={publicRoutes.signup}>
                    {tNav("signup")}
                    <ArrowRightIcon data-icon="inline-end" aria-hidden="true" />
                  </Link>
                </Button>
                <Button
                  asChild
                  size="lg"
                  variant="outline"
                  className="h-auto min-h-12 w-full border-primary-foreground/50 bg-transparent py-2 leading-tight whitespace-normal text-primary-foreground hover:bg-primary-foreground/10 hover:text-primary-foreground sm:w-auto"
                >
                  <Link href={publicRoutes.login}>{t("saveLogin")}</Link>
                </Button>
              </div>
              <Link
                href={publicRoutes.tryMyBusiness}
                className="inline-flex min-h-11 items-center text-sm font-medium text-primary-foreground underline underline-offset-4"
              >
                {t("saveTry")}
              </Link>
            </div>
          </div>
        </Reveal>
      </section>
    </>
  );
}
