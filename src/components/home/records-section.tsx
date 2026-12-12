import { ArrowRightIcon, CalendarDaysIcon, CircleCheckIcon } from "lucide-react";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { publicRoutes } from "@/config/site";
import { Link } from "@/i18n/navigation";
import { Money } from "@/lib/money";
import { Reveal } from "./reveal";

/** An example month, drawn as a card, so visitors see what the saved records turn into. */
const MONTH = {
  sales: Money.fromCents(61_200_000),
  costs: Money.fromCents(44_100_000),
};

/** Daily sales for the little chart, in percent of the tallest bar. */
const DAYS = [42, 58, 36, 64, 72, 50, 84, 60, 46, 76, 90, 68, 54, 96];

/** "See the whole month": a dark band with the pitch on one side and an example month on the other. */
export async function RecordsSection() {
  const [t, tHome, tNav, locale, format] = await Promise.all([
    getTranslations("home.records"),
    getTranslations("home"),
    getTranslations("nav"),
    getLocale(),
    getFormatter(),
  ]);

  const profit = MONTH.sales.subtract(MONTH.costs);
  const percent = format.number(profit.cents / MONTH.sales.cents, { style: "percent" });
  const points = [t("point1"), t("point2"), t("point3")];

  return (
    <section aria-labelledby="records-title" className="relative isolate overflow-hidden bg-primary-deep text-primary-foreground">
      <div
        aria-hidden="true"
        className="absolute -top-40 -left-32 -z-10 size-[26rem] rounded-full bg-primary/30 blur-3xl motion-safe:animate-blob"
      />
      <div
        aria-hidden="true"
        className="absolute -right-32 -bottom-40 -z-10 size-[30rem] rounded-full bg-sidebar-primary/15 blur-3xl motion-safe:animate-blob [animation-delay:-9s]"
      />

      <div className="mx-auto grid max-w-page items-center gap-12 px-4 py-16 sm:px-6 lg:grid-cols-2 lg:gap-16 lg:px-8 lg:py-24">
        <Reveal className="space-y-6">
          <h2 id="records-title" className="text-3xl font-bold tracking-tight text-balance sm:text-4xl">
            {t("title")}
          </h2>
          <p className="max-w-xl text-lg text-pretty text-primary-foreground/85">{t("body")}</p>
          <ul className="space-y-3">
            {points.map((point) => (
              <li key={point} className="flex items-start gap-3">
                <CircleCheckIcon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-sidebar-primary" />
                <span className="text-pretty">{point}</span>
              </li>
            ))}
          </ul>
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
        </Reveal>

        <Reveal delay={150} className="mx-auto w-full max-w-lg">
          <div
            aria-hidden="true"
            className="rounded-3xl bg-card p-6 text-card-foreground shadow-pop sm:p-8 lg:rotate-1"
          >
            <div className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
                <CalendarDaysIcon className="size-4 text-primary" />
                {t("month")}
              </span>
              <span className="money rounded-full bg-profit-soft px-3 py-1 text-sm font-semibold text-profit">
                {percent}
              </span>
            </div>
            <p className="mt-4 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              {tHome("previewProfit")}
            </p>
            <p className="money mt-1 text-4xl leading-none font-bold text-profit sm:text-5xl">
              {profit.format(locale, { trimZeroCents: true })}
            </p>

            <div className="mt-6 flex h-36 items-end gap-1.5 sm:gap-2">
              {DAYS.map((height, index) => (
                <span
                  key={index}
                  className={`flex-1 origin-bottom rounded-t-md transition-transform duration-700 ease-out group-data-[reveal=pending]/reveal:scale-y-0 motion-reduce:transition-none ${index >= DAYS.length - 3 ? "bg-primary" : "bg-primary/25"}`}
                  style={{ height: `${height}%`, transitionDelay: `${300 + index * 45}ms` }}
                />
              ))}
            </div>

            <dl className="mt-6 grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-muted/60 p-3">
                <dt className="text-sm text-muted-foreground">{t("sales")}</dt>
                <dd className="money mt-0.5 font-semibold">{MONTH.sales.format(locale, { trimZeroCents: true })}</dd>
              </div>
              <div className="rounded-xl bg-muted/60 p-3">
                <dt className="text-sm text-muted-foreground">{t("costs")}</dt>
                <dd className="money mt-0.5 font-semibold">{MONTH.costs.format(locale, { trimZeroCents: true })}</dd>
              </div>
            </dl>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
