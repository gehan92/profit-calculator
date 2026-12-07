import { AlertTriangleIcon, BoxesIcon, HandCoinsIcon, HourglassIcon, TurtleIcon, type LucideIcon } from "lucide-react";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { ListCard, ListRow } from "@/components/ui/list-row";
import { SectionCard } from "@/components/ui/section-card";
import type { Tone } from "@/components/ui/tone";
import { Money, type CurrencyCode } from "@/lib/money";
import { slugOf } from "@/lib/reports/report-kinds";
import { dashboardRoutes } from "@/lib/roles";
import { DUE_SOON_DAYS, SLOW_MOVING_DAYS } from "@/lib/stock/stock";
import type { StockAlerts } from "@/lib/stock/stock-alerts";

interface Row {
  key: string;
  href: string;
  icon: LucideIcon;
  text: string;
  detail?: string;
  tone: Extract<Tone, "warning" | "loss" | "brand">;
}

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
      tone: "brand",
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
      tone: late ? "loss" : soon ? "warning" : "brand",
    });
  }
  if (rows.length === 0) return null;

  return (
    <SectionCard title={t("title")} icon={BoxesIcon} tone="info" flush>
      <ListCard className="rounded-none border-x-0 border-b-0">
        {rows.map((row) => (
          <ListRow key={row.key} href={row.href} icon={row.icon} tone={row.tone} title={row.text} subtitle={row.detail} />
        ))}
      </ListCard>
    </SectionCard>
  );
}
