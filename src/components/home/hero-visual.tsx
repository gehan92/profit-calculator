import { LockKeyholeIcon, SendIcon, TrendingUpIcon } from "lucide-react";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import type { CSSProperties } from "react";
import { Money } from "@/lib/money";

/**
 * A static example of the profit calculator result (Part A5, scenario 1) drawn as a phone,
 * with three small cards floating around it. First-time visitors see what they will get
 * before typing anything. Everything moves in gently on load (and the little cards float);
 * with "reduce motion" on, it is a still picture.
 */
const EXAMPLE = {
  sales: Money.fromCents(2_500_000),
  stock: Money.fromCents(1_500_000),
  other: Money.fromCents(150_000),
};

/** The week chart's bar heights, in percent. The last two are today and yesterday. */
const WEEK = [38, 62, 48, 78, 58, 92, 70];

const after = (milliseconds: number): CSSProperties => ({ animationDelay: `${milliseconds}ms` });

export async function HeroVisual() {
  const [t, locale, format] = await Promise.all([
    getTranslations("home"),
    getLocale(),
    getFormatter(),
  ]);

  const profit = EXAMPLE.sales.subtract(Money.sum([EXAMPLE.stock, EXAMPLE.other]));
  const profitShare = profit.cents / EXAMPLE.sales.cents;
  const percent = format.number(profitShare, { style: "percent" });

  const rows = [
    { label: t("previewSales"), value: EXAMPLE.sales },
    { label: t("previewStock"), value: EXAMPLE.stock },
    { label: t("previewOther"), value: EXAMPLE.other },
  ];

  return (
    <div className="relative mx-auto w-full max-w-[19rem] sm:max-w-[21rem] xl:max-w-[23rem] 2xl:scale-[1.18]">
      <div
        aria-hidden="true"
        className="absolute -inset-8 -z-10 rounded-full bg-primary/20 blur-3xl motion-safe:animate-glow"
      />

      <figure className="relative rounded-[2.25rem] border-[9px] border-primary-deep bg-card p-4 shadow-pop motion-safe:animate-pop">
        <div aria-hidden="true" className="mx-auto mb-3 h-1.5 w-14 rounded-full bg-primary-deep/15" />
        <figcaption className="mb-3 flex items-center justify-between">
          <span className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            {t("previewLabel")}
          </span>
          <span aria-hidden="true" className="size-2 rounded-full bg-profit motion-safe:animate-pulse" />
        </figcaption>

        <dl className="space-y-2.5">
          {rows.map((row, index) => (
            <div
              key={row.label}
              className="flex items-center justify-between gap-3 motion-safe:animate-rise"
              style={after(350 + index * 130)}
            >
              <dt className="text-sm text-muted-foreground">{row.label}</dt>
              <dd className="money rounded-lg bg-muted/60 px-3 py-1.5 text-sm font-medium">
                {row.value.format(locale, { trimZeroCents: true })}
              </dd>
            </div>
          ))}
        </dl>

        <div className="panel-profit mt-4 rounded-xl p-4 motion-safe:animate-pop" style={after(800)}>
          <p className="text-xs font-semibold tracking-wide text-profit-foreground uppercase">
            {t("previewProfit")}
          </p>
          <p className="mt-1 flex flex-wrap items-baseline gap-x-2">
            <span className="money text-[2.25rem] leading-none font-bold text-profit xl:text-[2.5rem]">
              {profit.format(locale, { trimZeroCents: true })}
            </span>
            <span className="money text-base font-semibold text-profit-foreground">{percent}</span>
          </p>
          <div aria-hidden="true" className="mt-3 h-2 overflow-hidden rounded-full bg-profit/15">
            <div
              className="h-full origin-left rounded-full bg-profit motion-safe:animate-grow-x"
              style={{ width: `${Math.round(profitShare * 100)}%`, ...after(1100) }}
            />
          </div>
        </div>

        <div
          aria-hidden="true"
          className="mt-4 flex min-h-11 items-center justify-center gap-2 rounded-xl bg-profit px-3 py-2 text-center text-sm leading-tight font-semibold text-white motion-safe:animate-rise"
          style={after(1000)}
        >
          <SendIcon className="size-4 shrink-0" />
          {t("previewShare")}
        </div>
      </figure>

      {/* Three little cards that float around the phone; they only repeat what the phone says. */}
      <div
        aria-hidden="true"
        className="absolute -top-8 right-1 motion-safe:animate-pop sm:-right-6 lg:-right-10 xl:-right-20"
        style={after(1300)}
      >
        <div className="flex items-center gap-2.5 rounded-2xl border bg-card px-3 py-2 shadow-raised motion-safe:animate-float">
          <span className="flex size-9 items-center justify-center rounded-xl bg-profit-soft text-profit">
            <TrendingUpIcon className="size-5" />
          </span>
          <span className="leading-tight">
            <span className="block text-sm text-muted-foreground">{t("previewProfit")}</span>
            <span className="money block text-base font-bold text-profit">{percent}</span>
          </span>
        </div>
      </div>

      <div
        aria-hidden="true"
        className="absolute -bottom-14 left-3 motion-safe:animate-pop sm:-left-8 lg:-left-12 xl:-left-24"
        style={after(1500)}
      >
        <div
          className="rounded-2xl border bg-card px-3 py-2.5 shadow-raised motion-safe:animate-float"
          style={{ animationDelay: "-2s" }}
        >
          <span className="block text-sm text-muted-foreground">{t("chipWeek")}</span>
          <span className="mt-1.5 flex h-10 items-end gap-1.5">
            {WEEK.map((height, index) => (
              <span
                key={index}
                className={`w-2.5 origin-bottom rounded-t-sm motion-safe:animate-grow-y ${index >= WEEK.length - 2 ? "bg-primary" : "bg-primary/30"}`}
                style={{ height: `${height}%`, ...after(1700 + index * 90) }}
              />
            ))}
          </span>
        </div>
      </div>

      <div
        aria-hidden="true"
        className="absolute -right-24 bottom-28 hidden motion-safe:animate-pop xl:block"
        style={after(1700)}
      >
        <div
          className="flex items-center gap-2 rounded-full border bg-card py-1.5 pr-4 pl-1.5 shadow-raised motion-safe:animate-float"
          style={{ animationDelay: "-4s" }}
        >
          <span className="flex size-8 items-center justify-center rounded-full bg-primary-soft text-primary">
            <LockKeyholeIcon className="size-4" />
          </span>
          <span className="text-sm font-medium">{t("chipPrivate")}</span>
        </div>
      </div>
    </div>
  );
}
