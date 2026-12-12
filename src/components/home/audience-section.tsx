import { getTranslations } from "next-intl/server";
import { HomeScene, MarketScene, ShopScene, TukTukScene } from "./illustrations";
import { Reveal } from "./reveal";
import { SectionHeading } from "./section-heading";

const AUDIENCE = [
  { id: "shop", Scene: ShopScene },
  { id: "home", Scene: HomeScene },
  { id: "driver", Scene: TukTukScene },
  { id: "market", Scene: MarketScene },
] as const;

/** "Made for every small business": one picture card for each kind of seller. */
export async function AudienceSection() {
  const t = await getTranslations("home.audience");

  return (
    <section aria-labelledby="audience-title" className="border-t bg-card">
      <div className="mx-auto max-w-page px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
        <SectionHeading id="audience-title" title={t("title")} subtitle={t("subtitle")} />

        <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4 xl:gap-6">
          {AUDIENCE.map(({ id, Scene }, index) => (
            <Reveal as="li" key={id} delay={index * 120}>
              <article className="group/card h-full overflow-hidden rounded-2xl border bg-card shadow-card transition-all hover:-translate-y-1 hover:shadow-raised">
                <div className="aspect-[8/5] overflow-hidden">
                  <div className="size-full transition-transform duration-500 group-hover/card:scale-105 motion-reduce:transition-none">
                    <Scene />
                  </div>
                </div>
                <div className="space-y-1.5 p-5 sm:p-6">
                  <h3 className="text-lg font-semibold tracking-tight">{t(`${id}.title`)}</h3>
                  <p className="text-pretty text-muted-foreground">{t(`${id}.body`)}</p>
                </div>
              </article>
            </Reveal>
          ))}
        </ul>
      </div>
    </section>
  );
}
