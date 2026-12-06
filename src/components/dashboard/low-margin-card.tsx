import { AlertTriangleIcon, ArrowRightIcon } from "lucide-react";
import { getFormatter, getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import type { LowMarginProduct } from "@/lib/products/low-margin";
import { dashboardRoutes } from "@/lib/roles";
import { cn } from "@/lib/utils";

/** The card names this many products; the rest are counted ("and 4 more"). */
const NAMED = 3;

/**
 * Home → one card when any product sells at a loss or under the shop's limit
 * (D1.1, switch `low_margin_alert`). Shows nothing when all is well.
 */
export async function LowMarginCard({ products }: { products: readonly LowMarginProduct[] }) {
  if (products.length === 0) return null;

  const [t, tProducts, format] = await Promise.all([
    getTranslations("dashboard"),
    getTranslations("products"),
    getFormatter(),
  ]);
  const oneDecimal = (pct: number) =>
    format.number(pct / 100, { style: "percent", minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const named = products.slice(0, NAMED);
  const more = products.length - named.length;

  return (
    <section
      aria-labelledby="low-margin-title"
      className="space-y-4 rounded-2xl border border-warning/40 bg-warning/10 p-5 sm:p-6"
    >
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-warning/20 text-warning-foreground">
          <AlertTriangleIcon aria-hidden="true" className="size-5" />
        </span>
        <div>
          <h2 id="low-margin-title" className="text-lg font-semibold">
            {t("lowMarginTitle", { count: products.length })}
          </h2>
          <p className="text-sm text-muted-foreground">{t("lowMarginBody")}</p>
        </div>
      </div>

      <ul className="space-y-2">
        {named.map((product) => (
          <li key={product.id} className="flex items-center justify-between gap-3 rounded-xl bg-background px-4 py-3">
            <span className="min-w-0 line-clamp-2 font-medium wrap-anywhere">{product.name}</span>
            <span
              className={cn(
                "money shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold sm:text-sm",
                product.level === "loss" ? "bg-loss/10 text-loss" : "bg-warning/15 text-warning-foreground",
              )}
            >
              {tProducts(product.level === "loss" ? "lossBadge" : "lowBadge", { percent: oneDecimal(product.marginPct) })}
            </span>
          </li>
        ))}
      </ul>
      {more > 0 && <p className="text-sm text-muted-foreground">{t("lowMarginMore", { count: more })}</p>}

      <Button asChild variant="outline" className="w-full bg-background sm:w-auto">
        <Link href={dashboardRoutes.products}>
          {t("lowMarginOpen")}
          <ArrowRightIcon data-icon="inline-end" aria-hidden="true" />
        </Link>
      </Button>
    </section>
  );
}
