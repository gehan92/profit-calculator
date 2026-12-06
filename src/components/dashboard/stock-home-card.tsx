import { AlertTriangleIcon, BoxesIcon, HandCoinsIcon, HourglassIcon, TurtleIcon, type LucideIcon } from "lucide-react";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { Money, type CurrencyCode } from "@/lib/money";
import { slugOf } from "@/lib/reports/report-kinds";
import { dashboardRoutes } from "@/lib/roles";
import { DUE_SOON_DAYS, SLOW_MOVING_DAYS } from "@/lib/stock/stock";
import type { StockAlerts } from "@/lib/stock/stock-alerts";
import { cn } from "@/lib/utils";

interface Row {
  key: string;
  href: string;
  icon: LucideIcon;
  text: string;
  detail?: string;
  tone: "warning" | "loss" | "neutral";
}

const TONE: Record<Row["tone"], string> = {
  warning: "bg-warning/20 text-warning-foreground",
  loss: "bg-loss/10 text-loss",
  neutral: "bg-primary-soft text-primary",
};

/**
 * Home → what stock needs today (spec D11 "Home cards"): "3 items low on stock",
 * "2 batches expire within 30 days", "Rs 302,000 owed to suppliers, next due 31 Dec". Once a week
 * it also names the products that have not sold for 60 days, and a payment due within 7 days (or
 * late) gets a warning colour. Every row opens the screen where it can be dealt with. Owner and Viewer only.
 * `slowReportOpen` says the Pro Slow-moving report may be opened; if not the row opens the Stock list.
 */
export async function StockHomeCard({ alerts, currency, slowReportOpen = false }: { alerts: StockAlerts; currency: CurrencyCode; slowReportOpen?: boolean }) {
  const [t, locale, format] = await Promise.all([getTranslations("stock.home"), getLocale(), getFormatter()]);
  const money = (cents: number) => Money.fromCents(cents, currency).format(locale, { trimZeroCents: true });
  const day = (date: string) => format.dateTime(new Date(`${date}T00:00:00Z`), { day: "numeric", month: "short", timeZone: "UTC" });

  const rows: Row[] = [];
  if (alerts.lowCount > 0) rows.push({ key: "low", href: dashboardRoutes.stockToBuy, icon: BoxesIcon, text: t("low", { count: alerts.lowCount }), tone: "warning" });
  if (alerts.expiredCount > 0) rows.push({ key: "expired", href: dashboardRoutes.stock, icon: AlertTriangleIcon, text: t("expired", { count: alerts.expiredCount }), tone: "loss" });
  if (alerts.expiringCount > 0) rows.push({ key: "expiring", href: dashboardRoutes.stock, icon: HourglassIcon, text: t("expiring", { count: alerts.expiringCount }), tone: "warning" });
  if (alerts.slowCount > 0) {
    rows.push({
      key: "slow",
      href: slowReportOpen ? `${dashboardRoutes.reports}/${slugOf("stock_slow")}` : dashboardRoutes.stock,
      icon: TurtleIcon,
      text: t("slow", { count: alerts.slowCount, days: SLOW_MOVING_DAYS }),
      detail: t("slowStuck", { amount: money(alerts.slowCents) }),
      tone: "neutral",
    });
  }
  if (alerts.owedCents > 0) {
    const days = alerts.dueInDays;
    const late = days !== null && days < 0;
    const soon = days !== null && days <= DUE_SOON_DAYS;
    rows.push({
      key: "owed",
      href: dashboardRoutes.suppliers,
      icon: HandCoinsIcon,
      text: t("owed", { amount: money(alerts.owedCents) }),
      detail: alerts.nextDue ? (late ? t("overdue", { date: day(alerts.nextDue) }) : soon ? t("dueSoon", { days: days ?? 0, date: day(alerts.nextDue) }) : t("nextDue", { date: day(alerts.nextDue) })) : undefined,
      tone: late ? "loss" : soon ? "warning" : "neutral",
    });
  }
  if (rows.length === 0) return null;

  return (
    <section aria-labelledby="stock-home-title" className="space-y-3 rounded-2xl border bg-background p-5 sm:p-6">
      <h2 id="stock-home-title" className="text-lg font-semibold">
        {t("title")}
      </h2>
      <ul className="space-y-2">
        {rows.map((row) => (
          <li key={row.key}>
            <Link href={row.href} className="flex min-h-14 items-center gap-3 rounded-xl bg-card px-4 py-3 transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:outline-none">
              <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-xl", TONE[row.tone])}>
                <row.icon aria-hidden="true" className="size-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-medium text-pretty">{row.text}</span>
                {row.detail && <span className="block text-sm text-muted-foreground">{row.detail}</span>}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
