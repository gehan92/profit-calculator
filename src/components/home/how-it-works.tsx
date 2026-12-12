import { ArrowRightIcon, KeyboardIcon, ShareIcon, TrendingUpIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { IconBox } from "@/components/ui/icon-box";
import { Reveal } from "./reveal";
import { SectionHeading } from "./section-heading";

const STEPS = [
  { id: "step1", icon: KeyboardIcon, tone: "brand" },
  { id: "step2", icon: TrendingUpIcon, tone: "profit" },
  { id: "step3", icon: ShareIcon, tone: "info" },
] as const;

/** Three steps from typing the numbers to sharing the answer. */
export async function HowItWorks() {
  const t = await getTranslations("home.how");

  return (
    <section aria-labelledby="how-title" className="border-t">
      <div className="mx-auto max-w-page px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
        <SectionHeading id="how-title" title={t("title")} subtitle={t("subtitle")} />

        <ol className="grid gap-6 md:grid-cols-3 md:gap-9">
          {STEPS.map(({ id, icon, tone }, index) => (
            <Reveal as="li" key={id} delay={index * 140} className="relative">
              <div className="relative h-full overflow-hidden rounded-2xl border bg-card p-6 shadow-card transition-all hover:-translate-y-1 hover:shadow-raised sm:p-8">
                <span
                  aria-hidden="true"
                  className="absolute top-2 right-5 text-7xl leading-none font-bold text-primary/10 select-none"
                >
                  {index + 1}
                </span>
                <IconBox icon={icon} tone={tone} size="xl" />
                <h3 className="mt-5 text-xl font-semibold tracking-tight text-balance">{t(`${id}.title`)}</h3>
                <p className="mt-2 text-pretty text-muted-foreground">{t(`${id}.body`)}</p>
              </div>
              {index < STEPS.length - 1 && (
                <span
                  aria-hidden="true"
                  className="absolute top-1/2 -right-[2.2rem] z-10 hidden size-10 -translate-y-1/2 items-center justify-center rounded-full border bg-card text-primary shadow-card md:flex"
                >
                  <ArrowRightIcon className="size-5" />
                </span>
              )}
            </Reveal>
          ))}
        </ol>
      </div>
    </section>
  );
}
