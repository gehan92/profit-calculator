import { CalculatorIcon, LightbulbIcon, MessageCircleIcon, ShieldCheckIcon, SmartphoneIcon, TrendingUpIcon, type LucideIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { PageHero } from "@/components/layout/page-hero";
import { Button } from "@/components/ui/button";
import { IconBox } from "@/components/ui/icon-box";
import type { Tone } from "@/components/ui/tone";
import { publicRoutes } from "@/config/site";
import { Link } from "@/i18n/navigation";
import { readLegalSections } from "./legal-sections";

/** One icon and colour for each of the middle cards, in order (the list repeats if there are more cards). */
const FEATURES: { icon: LucideIcon; tone: Tone }[] = [
  { icon: CalculatorIcon, tone: "brand" },
  { icon: ShieldCheckIcon, tone: "profit" },
  { icon: SmartphoneIcon, tone: "info" },
];

/**
 * The About page: the story first, then one icon card for each thing the tool offers,
 * then a closing band that invites a message. It reads the same list of sections as the
 * other text pages: the first is the story, the last is the invitation, the rest are cards.
 */
export async function AboutContent() {
  const t = await getTranslations();
  const sections = readLegalSections(t.raw("about.sections"));
  const story = sections[0];
  const closing = sections.length > 2 ? sections[sections.length - 1] : undefined;
  const cards = sections.slice(1, closing ? -1 : undefined);

  return (
    <>
      <PageHero icon={TrendingUpIcon} eyebrow={t("footer.about")} title={t("about.title")} intro={t("about.intro")}>
        <div className="mt-6">
          <Button
            asChild
            size="lg"
            variant="secondary"
            className="h-auto min-h-11 bg-card py-2 text-center leading-tight whitespace-normal text-primary hover:bg-primary-soft"
          >
            <Link href="/profit-calculator">{t("about.calcButton")}</Link>
          </Button>
        </div>
      </PageHero>

      <div className="mt-8 space-y-6 lg:mt-12">
        <section
          aria-labelledby="about-story"
          className="grid gap-6 rounded-3xl border bg-card p-6 shadow-card sm:p-10 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:items-center lg:gap-14 xl:p-14"
        >
          <div className="flex flex-col gap-5">
            <IconBox icon={LightbulbIcon} size="xl" tone="warning" />
            <h2 id="about-story" className="text-2xl font-bold tracking-tight text-balance sm:text-3xl xl:text-4xl">
              {story.title}
            </h2>
          </div>
          <div className="max-w-3xl space-y-4">
            {story.body.map((paragraph) => (
              <p key={paragraph} className="text-lg leading-relaxed text-pretty text-foreground/80 xl:text-xl">
                {paragraph}
              </p>
            ))}
          </div>
        </section>

        {cards.length > 0 && (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {cards.map((card, index) => {
              const { icon, tone } = FEATURES[index % FEATURES.length];
              return (
                <section
                  key={card.title}
                  aria-labelledby={`about-card-${index}`}
                  className="flex flex-col gap-4 rounded-2xl border bg-card p-6 shadow-card sm:p-8"
                >
                  <IconBox icon={icon} tone={tone} size="lg" />
                  <h2 id={`about-card-${index}`} className="text-xl font-semibold tracking-tight text-balance">
                    {card.title}
                  </h2>
                  <div className="space-y-3">
                    {card.body.map((paragraph) => (
                      <p key={paragraph} className="leading-relaxed text-pretty text-muted-foreground">
                        {paragraph}
                      </p>
                    ))}
                  </div>
                </section>
              );
            })}
          </div>
        )}

        {closing && (
          <section
            aria-labelledby="about-closing"
            className="flex flex-col gap-6 rounded-3xl bg-primary-deep p-8 text-primary-foreground sm:p-10 lg:flex-row lg:items-center lg:justify-between xl:p-14"
          >
            <div className="max-w-2xl space-y-2">
              <h2 id="about-closing" className="text-2xl font-bold tracking-tight text-balance">
                {closing.title}
              </h2>
              {closing.body.map((paragraph) => (
                <p key={paragraph} className="text-pretty text-primary-foreground/85">
                  {paragraph}
                </p>
              ))}
            </div>
            <Button
              asChild
              size="lg"
              variant="secondary"
              className="h-auto min-h-11 w-full bg-card py-2 text-center leading-tight whitespace-normal text-primary hover:bg-primary-soft sm:w-auto"
            >
              <Link href={publicRoutes.feedback}>
                <MessageCircleIcon data-icon="inline-start" aria-hidden="true" />
                {t("legal.contactButton")}
              </Link>
            </Button>
          </section>
        )}
      </div>
    </>
  );
}
