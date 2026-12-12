import {
  CalendarDaysIcon,
  LanguagesIcon,
  MessageCircleIcon,
  PackageIcon,
  ShieldCheckIcon,
  WifiIcon,
} from "lucide-react";
import { getTranslations } from "next-intl/server";
import { IconBox } from "@/components/ui/icon-box";
import { cn } from "@/lib/utils";
import { Reveal } from "./reveal";
import { SectionHeading } from "./section-heading";

/**
 * The six cards, in the order they are drawn. The wide ones sit in a zig-zag so every row
 * is full: wide + narrow, narrow + wide, narrow + wide (three columns on a laptop), and
 * two columns on a tablet. (Full class names on purpose, so Tailwind can read them.)
 */
const FEATURES = [
  { id: "private", icon: ShieldCheckIcon, tone: "brand", span: "sm:col-span-2" },
  { id: "languages", icon: LanguagesIcon, tone: "violet", span: "" },
  { id: "offline", icon: WifiIcon, tone: "info", span: "" },
  { id: "monthly", icon: CalendarDaysIcon, tone: "brand", span: "sm:col-span-2" },
  { id: "whatsapp", icon: MessageCircleIcon, tone: "profit", span: "" },
  { id: "stock", icon: PackageIcon, tone: "warning", span: "lg:col-span-2" },
] as const;

const MONTH_BARS = [34, 52, 44, 66, 58, 80, 62, 88, 72, 96];

/** What the app offers, as a grid of cards. The first one (privacy) is dark to stand out. */
export async function FeaturesSection() {
  const t = await getTranslations("home.features");

  return (
    <section aria-labelledby="features-title" className="border-t">
      <div className="mx-auto max-w-page px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
        <SectionHeading id="features-title" title={t("title")} subtitle={t("subtitle")} />

        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:gap-6">
          {FEATURES.map(({ id, icon: Icon, tone, span }, index) => {
            const dark = id === "private";
            return (
              <Reveal as="li" key={id} delay={(index % 3) * 120} className={span}>
                <article
                  className={cn(
                    "relative flex h-full flex-col gap-4 overflow-hidden rounded-2xl border p-6 shadow-card transition-all hover:-translate-y-1 hover:shadow-raised sm:p-8",
                    dark ? "border-transparent bg-primary-deep text-primary-foreground" : "bg-card",
                  )}
                >
                  {dark && (
                    <ShieldCheckIcon
                      aria-hidden="true"
                      className="absolute -right-8 -bottom-10 size-52 text-primary-foreground/10 motion-safe:animate-float"
                    />
                  )}
                  <IconBox
                    icon={Icon}
                    tone={tone}
                    size="lg"
                    className={dark ? "bg-primary-foreground/15 text-primary-foreground" : undefined}
                  />
                  <div className={cn("space-y-2", id === "monthly" && "sm:max-w-[62%]", id === "stock" && "lg:max-w-[62%]", dark && "sm:max-w-[70%]")}>
                    <h3 className="text-xl font-semibold tracking-tight text-balance">{t(`${id}.title`)}</h3>
                    <p className={cn("text-pretty", dark ? "text-primary-foreground/85" : "text-muted-foreground")}>
                      {t(`${id}.body`)}
                    </p>
                  </div>

                  {id === "monthly" && (
                    <span aria-hidden="true" className="absolute right-8 bottom-8 hidden h-20 items-end gap-1.5 sm:flex">
                      {MONTH_BARS.map((height, barIndex) => (
                        <span
                          key={barIndex}
                          className={cn(
                            "w-2.5 origin-bottom rounded-t-sm transition-transform duration-700 ease-out group-data-[reveal=pending]/reveal:scale-y-0 motion-reduce:transition-none",
                            barIndex >= MONTH_BARS.length - 3 ? "bg-primary" : "bg-primary/25",
                          )}
                          style={{ height: `${height}%`, transitionDelay: `${barIndex * 50}ms` }}
                        />
                      ))}
                    </span>
                  )}
                  {id === "stock" && (
                    <span aria-hidden="true" className="absolute top-8 right-8 hidden w-32 space-y-2.5 lg:block">
                      {["bg-profit", "bg-warning", "bg-loss"].map((dot, rowIndex) => (
                        <span key={dot} className="flex items-center gap-2">
                          <span className={cn("size-2.5 rounded-full", dot)} />
                          <span
                            className="h-2 rounded-full bg-muted"
                            style={{ width: `${88 - rowIndex * 22}%` }}
                          />
                        </span>
                      ))}
                    </span>
                  )}
                </article>
              </Reveal>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
