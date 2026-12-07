import {
  ArrowLeftRightIcon,
  BoxesIcon,
  CalendarCheckIcon,
  CalendarClockIcon,
  CalendarDaysIcon,
  CalendarRangeIcon,
  ClipboardCheckIcon,
  FileTextIcon,
  HourglassIcon,
  LandmarkIcon,
  LockIcon,
  PackageIcon,
  PackageXIcon,
  PiggyBankIcon,
  ReceiptTextIcon,
  ScaleIcon,
  ShoppingCartIcon,
  TrendingUpIcon,
  type LucideIcon,
} from "lucide-react";
import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BankCheckList } from "@/components/reports/bank-check-list";
import { getReportText } from "@/components/reports/get-report-text";
import { SettingsLink } from "@/components/settings/settings-link";
import { Badge } from "@/components/ui/badge";
import { IconBox } from "@/components/ui/icon-box";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { requireReportsPage } from "@/lib/auth/dashboard-access";
import { reportDay, timeZoneOf } from "@/lib/reports/report-format";
import { MONEY_REPORT_KINDS, REPORT_KIND_INFO, STOCK_REPORT_KINDS, slugOf, type ReportKind } from "@/lib/reports/report-kinds";
import { reportQuery, requestOf } from "@/lib/reports/report-params";
import { reportSwitches } from "@/lib/reports/report-access";
import { ReportRepository } from "@/lib/reports/report-repository";
import { can, dashboardRoutes } from "@/lib/roles";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/dashboard/reports">): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};

  const t = await getTranslations({ locale, namespace: "reports" });
  return { title: t("title"), robots: { index: false, follow: false } };
}

const ICONS: Record<ReportKind, LucideIcon> = {
  daily: CalendarDaysIcon,
  monthly: CalendarRangeIcon,
  expenses: ReceiptTextIcon,
  real_profit: PiggyBankIcon,
  pnl: ScaleIcon,
  bank: LandmarkIcon,
  products: PackageIcon,
  year_end: CalendarCheckIcon,
  stock_on_hand: BoxesIcon,
  stock_movement: ArrowLeftRightIcon,
  stock_purchases: ShoppingCartIcon,
  stock_batch_profit: TrendingUpIcon,
  stock_slow: HourglassIcon,
  stock_expiry: CalendarClockIcon,
  stock_losses: PackageXIcon,
  stock_count: ClipboardCheckIcon,
};

/**
 * /[locale]/dashboard/reports — the reports (spec D10): a card for each report
 * that the admin has switched on (a Pro report on a shop that is not on Pro shows
 * a lock and leads to the upgrade card), the reports made lately and the bank
 * check codes. Owner and Viewer; Staff get a 404. A report that is switched off
 * has no card here and no page.
 */
export default function ReportsPage({ params }: PageProps<"/[locale]/dashboard/reports">) {
  return (
    <div className="w-full px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <Suspense fallback={<ReportsSkeleton />}>
        <ReportsContent params={params} />
      </Suspense>
    </div>
  );
}

async function ReportsContent({ params }: Pick<PageProps<"/[locale]/dashboard/reports">, "params">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();

  const context = await requireReportsPage(locale);
  const { membership } = context;
  const [t, tSettings, switches, supabase] = await Promise.all([
    getTranslations({ locale, namespace: "reports" }),
    getTranslations({ locale, namespace: "settings" }),
    reportSwitches(context, locale),
    createSupabaseServerClient(),
  ]);
  const reports = new ReportRepository(supabase);
  const [recent, checks, text] = await Promise.all([
    reports.recent(membership.business.id),
    switches.open.includes("bank") ? reports.bankChecks(membership.business.id) : [],
    getReportText(locale, membership.business.currency),
  ]);
  const timeZone = timeZoneOf(membership.business.currency);
  // Only reports that can still be opened are listed; a switched-off or locked one is not.
  const openable = recent.filter((made) => switches.open.includes(made.kind));
  // A card for every report that is On: the ones this shop's plan does not include are locked.
  const shown = (kind: ReportKind) => switches.open.includes(kind) || switches.locked.includes(kind);
  const cards = MONEY_REPORT_KINDS.filter(shown);
  // The stock reports are listed on their own, and only for a shop that keeps stock.
  const stockCards = STOCK_REPORT_KINDS.filter(shown);

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{t("title")}</h1>
        <p className="text-muted-foreground">{t("intro")}</p>
      </header>

      {cards.length === 0 && stockCards.length === 0 ? (
        <p className="rounded-2xl border bg-card p-5 text-muted-foreground">{t("noneOn")}</p>
      ) : (
        <>
          {cards.length > 0 && <ReportCards kinds={cards} locked={switches.locked} t={t} />}
          {stockCards.length > 0 && (
            <section className="space-y-3" aria-labelledby="stock-reports">
              <div className="space-y-1">
                <h2 id="stock-reports" className="text-lg font-semibold">
                  {t("stockTitle")}
                </h2>
                <p className="text-sm text-muted-foreground">{t("stockIntro")}</p>
              </div>
              <ReportCards kinds={stockCards} locked={switches.locked} t={t} />
            </section>
          )}
        </>
      )}

      <section className="space-y-2" aria-labelledby="recent-reports">
        <h2 id="recent-reports" className="text-lg font-semibold">
          {t("recent.title")}
        </h2>
        {openable.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("recent.empty")}</p>
        ) : (
          <ul className="divide-y rounded-2xl border bg-card">
            {openable.map((made) => {
              const kind = made.kind;
              const query = reportQuery(requestOf(kind, made.period));
              return (
                <li key={made.id}>
                  <Link
                    href={`/dashboard/reports/${slugOf(kind)}?${query}`}
                    className="flex min-h-14 flex-col justify-center gap-0.5 px-4 py-2 hover:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                  >
                    <span className="font-medium">
                      {t(`kinds.${kind}.name`)} · {text.period(made.period, (values) => t("doc.range", values))}
                    </span>
                    <span className="text-sm text-muted-foreground">
                      {t(`recent.format.${made.format}`)} · {text.day(reportDay(made.madeAt, timeZone))}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {switches.open.includes("bank") && (
        <BankCheckList
          locale={locale}
          currency={membership.business.currency}
          checks={checks}
          text={text}
          canSwitch={can(membership.role, "editReportDetails")}
          now={new Date()}
        />
      )}

      {can(membership.role, "editReportDetails") && (
        <SettingsLink
          href={dashboardRoutes.reportDetails}
          icon={FileTextIcon}
          title={tSettings("reportDetailsTitle")}
          body={tSettings("reportDetailsBody")}
        />
      )}
    </div>
  );
}

/** A colour for each report card, in a fixed order, so the grid is easy to scan. */
const REPORT_TONES = ["brand", "info", "violet", "warning", "profit", "loss"] as const;

/** One card for each report: its name, plan and what it answers; a lock when the shop's plan does not include it. */
function ReportCards({
  kinds,
  locked,
  t,
}: {
  kinds: readonly ReportKind[];
  locked: readonly ReportKind[];
  t: Awaited<ReturnType<typeof getTranslations<"reports">>>;
}) {
  return (
    <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
      {kinds.map((kind, index) => {
        const Icon = ICONS[kind];
        const isLocked = locked.includes(kind);
        return (
          <li key={kind}>
            <Link
              href={`/dashboard/reports/${slugOf(kind)}`}
              className="flex h-full min-h-24 items-start gap-3 rounded-2xl border bg-card p-4 transition-colors sm:p-5 hover:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
            >
              <IconBox icon={isLocked ? LockIcon : Icon} tone={isLocked ? "neutral" : REPORT_TONES[index % REPORT_TONES.length]} />
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2 font-semibold">
                  {t(`kinds.${kind}.name`)}
                  <Badge variant="secondary">{REPORT_KIND_INFO[kind].plan === "free" ? t("free") : t("pro")}</Badge>
                </span>
                <span className="block text-sm text-pretty text-muted-foreground">{t(`kinds.${kind}.about`)}</span>
                {isLocked && <span className="mt-1 block text-sm font-medium text-primary">{t("lockedHint")}</span>}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function ReportsSkeleton() {
  return (
    <div className="space-y-5" aria-hidden="true">
      <Skeleton className="h-8 w-40" />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Skeleton className="h-24 rounded-2xl" />
        <Skeleton className="h-24 rounded-2xl" />
        <Skeleton className="h-24 rounded-2xl" />
        <Skeleton className="h-24 rounded-2xl" />
      </div>
      <Skeleton className="h-40 w-full rounded-2xl" />
    </div>
  );
}
