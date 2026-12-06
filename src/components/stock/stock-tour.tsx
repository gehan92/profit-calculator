"use client";

import { useTranslations } from "next-intl";
import { useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { browserStore } from "@/lib/browser-store";
import { dashboardRoutes } from "@/lib/roles";
import { STOCK_TOUR_STEPS } from "@/lib/stock/stock-help";
import { cn } from "@/lib/utils";

/** What the browser remembers once the owner has seen the tour (or skipped it), one for each shop. */
const tourKey = (businessId: string) => `stock-tour-v1:${businessId}`;

/**
 * The first-time tour on Stock (spec D11 "Help pages and first-time tour"): 1 enter the opening
 * stock, 2 sell as usual from Add, 3 check the Stock list each morning. It shows until the owner
 * finishes or skips it, and then never again on this device. The server and the first browser
 * render show nothing, so a returning owner never sees it flash.
 */
export function StockTour({ businessId }: { businessId: string }) {
  const t = useTranslations("stock.tour");
  const key = tourKey(businessId);
  const saved = useSyncExternalStore(
    browserStore.subscribe,
    () => browserStore.read(key),
    () => "pending",
  );
  const [index, setIndex] = useState(0);

  if (saved !== null) return null;

  const step = STOCK_TOUR_STEPS[index]!;
  const last = index === STOCK_TOUR_STEPS.length - 1;
  const finish = () => browserStore.write(key, "done");

  return (
    <section aria-labelledby="stock-tour-title" className="space-y-4 rounded-2xl border border-primary/30 bg-primary-soft p-5">
      <div className="space-y-1">
        <h2 id="stock-tour-title" className="text-lg font-semibold text-primary">
          {t("title")}
        </h2>
        <p className="text-sm text-muted-foreground">{t("stepOf", { current: index + 1, total: STOCK_TOUR_STEPS.length })}</p>
      </div>

      <div aria-live="polite" className="space-y-1">
        <h3 className="font-semibold">{t(`${step}.title`)}</h3>
        <p className="text-pretty">{t(`${step}.body`)}</p>
      </div>

      <ol aria-hidden="true" className="flex gap-1.5">
        {STOCK_TOUR_STEPS.map((name, position) => (
          <li key={name} className={cn("h-1.5 w-8 rounded-full", position <= index ? "bg-primary" : "bg-primary/20")} />
        ))}
      </ol>

      <div className="flex flex-wrap items-center gap-2">
        {index > 0 && (
          <Button type="button" variant="outline" className="h-11 bg-background px-4" onClick={() => setIndex(index - 1)}>
            {t("back")}
          </Button>
        )}
        {last ? (
          <Button type="button" className="h-11 px-5" onClick={finish}>
            {t("done")}
          </Button>
        ) : (
          <Button type="button" className="h-11 px-5" onClick={() => setIndex(index + 1)}>
            {t("next")}
          </Button>
        )}
        {!last && (
          <Button type="button" variant="ghost" className="h-11 px-4" onClick={finish}>
            {t("skip")}
          </Button>
        )}
        <Link href={dashboardRoutes.stockHelp} className="ms-auto text-sm font-medium text-primary underline-offset-4 hover:underline">
          {t("guide")}
        </Link>
      </div>
    </section>
  );
}
