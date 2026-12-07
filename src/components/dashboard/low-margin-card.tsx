import { AlertTriangleIcon, ArrowRightIcon } from "lucide-react";
import { getFormatter, getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { IconBox } from "@/components/ui/icon-box";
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
    <section aria-labelledby="low-margin-title" className="min-w-0 rounded-2xl border border-warning/30 bg-card">
      <header className="flex items-start gap-3 px-5 pt-5 sm:px-6 sm:pt-6">
        <IconBox icon={AlertTriangleIcon} tone="warning" />
        <div className="min-w-0">
          <h2 id="low-margin-title" className="text-lg leading-snug font-semibold">
            {t("lowMarginTitle", { count: products.length })}
          </h2>
          <p className="text-sm text-muted-foreground">{t("lowMarginBody")}</p>
        </div>
      </header>

      <ul className="mt-4 divide-y border-t">
        {named.map((product) => (
          <li key={product.id} className="flex items-center justify-between gap-3 px-5 py-3 sm:px-6">
            <span className="min-w-0 line-clamp-2 font-semibold wrap-anywhere">{product.name}</span>
            <span
              className={cn(
                "money shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold sm:text-sm",
                product.level === "loss" ? "bg-loss-soft text-loss" : "bg-warning-soft text-warning-foreground",
              )}
            >
              {tProducts(product.level === "loss" ? "lossBadge" : "lowBadge", { percent: oneDecimal(product.marginPct) })}
            </span>
          </li>
        ))}
      </ul>

      <div className="space-y-3 border-t px-5 py-4 sm:px-6">
        {more > 0 && <p className="text-sm text-muted-foreground">{t("lowMarginMore", { count: more })}</p>}
        <Button asChild variant="outline" className="w-full sm:w-auto">
          <Link href={dashboardRoutes.products}>
            {t("lowMarginOpen")}
            <ArrowRightIcon data-icon="inline-end" aria-hidden="true" />
          </Link>
        </Button>
      </div>
    </section>
  );
}
