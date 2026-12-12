import { ShieldAlertIcon, ShieldCheckIcon, ShieldQuestionIcon, type LucideIcon } from "lucide-react";
import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getReportText } from "@/components/reports/get-report-text";
import { Skeleton } from "@/components/ui/skeleton";
import { VerifyCodeForm } from "@/components/verify/verify-code-form";
import { routing } from "@/i18n/routing";
import { reportDay, reportMoney, timeZoneOf } from "@/lib/reports/report-format";
import { isReportKind } from "@/lib/reports/report-kinds";
import { codeFromAddress, findReportCheck, type ReportCheck } from "@/lib/reports/report-check";
import { createSupabasePublicClient } from "@/lib/supabase/public";
import { cn } from "@/lib/utils";

export async function generateMetadata({ params }: PageProps<"/[locale]/verify/[code]">): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};

  const t = await getTranslations({ locale, namespace: "verify" });
  // A code is private to the bank and the shop: never indexed, never passed on in a "Referer".
  return { title: t("metaTitle"), robots: { index: false, follow: false }, referrer: "no-referrer" };
}

/**
 * One example code, so the page can be prepared ahead. Any other code is looked up
 * when it is asked for (a check is always a live question to the database).
 */
export function generateStaticParams() {
  return [{ code: "AAAAAAAAAA" }];
}

/**
 * /[locale]/verify/[code] — the public bank check (spec D10). No login: a bank
 * officer scans the QR code or types the code printed on a Bank-ready report and
 * sees whether it is real and the totals that were printed on it. A switched-off
 * or expired code says so and shows no numbers.
 */
export default function VerifyPage({ params }: PageProps<"/[locale]/verify/[code]">) {
  return (
    <div className="mx-auto w-full max-w-page px-4 py-8 sm:px-6 sm:py-12 lg:px-8 lg:py-16">
      <Suspense fallback={<VerifySkeleton />}>
        <VerifyContent params={params} />
      </Suspense>
    </div>
  );
}

const LOOK: Record<ReportCheck["state"], { icon: LucideIcon; box: string }> = {
  valid: { icon: ShieldCheckIcon, box: "border-emerald-600/40 bg-emerald-50 text-emerald-950 dark:bg-emerald-950/30 dark:text-emerald-50" },
  revoked: { icon: ShieldAlertIcon, box: "border-amber-600/40 bg-amber-50 text-amber-950 dark:bg-amber-950/30 dark:text-amber-50" },
  expired: { icon: ShieldAlertIcon, box: "border-amber-600/40 bg-amber-50 text-amber-950 dark:bg-amber-950/30 dark:text-amber-50" },
  unknown: { icon: ShieldQuestionIcon, box: "border-border bg-card" },
};

async function VerifyContent({ params }: Pick<PageProps<"/[locale]/verify/[code]">, "params">) {
  const { locale, code: raw } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();

  const t = await getTranslations({ locale, namespace: "verify" });
  const code = codeFromAddress(raw);
  const check: ReportCheck = code ? await findReportCheck(createSupabasePublicClient(), code) : { state: "unknown" };
  const { icon: Icon, box } = LOOK[check.state];
  const shop = check.state === "unknown" ? "" : check.shop;

  return (
    // Phone: title, answer, then "check another code". Laptop: title and the code box on the left, the answer on the right.
    <div className="grid gap-6 lg:grid-cols-2 lg:grid-rows-[auto_1fr] lg:items-start lg:gap-x-10">
      <h1 className="text-2xl font-bold tracking-tight text-balance sm:text-3xl xl:text-4xl lg:col-start-1 lg:row-start-1">
        {t("title")}
      </h1>

      <section
        aria-labelledby="verify-state"
        className={cn("space-y-4 rounded-2xl border p-5 sm:p-6 lg:col-start-2 lg:row-span-2 lg:row-start-1", box)}
      >
        <div className="flex items-start gap-3">
          <Icon aria-hidden="true" className="mt-0.5 size-7 shrink-0" />
          <div className="min-w-0 space-y-1">
            <h2 id="verify-state" className="text-xl font-semibold text-balance">
              {t(`${check.state}.title`)}
            </h2>
            {check.state !== "valid" && <p className="text-pretty">{t(`${check.state}.body`, { shop })}</p>}
          </div>
        </div>

        {check.state === "valid" && <ValidDetails locale={locale} check={check} />}
      </section>

      <div className="rounded-2xl border bg-card p-5 shadow-card sm:p-6 lg:col-start-1 lg:row-start-2">
        <VerifyCodeForm initial={code ?? ""} />
      </div>
    </div>
  );
}

/** What a valid code says: the shop, the report, the days, and the totals that were printed. */
async function ValidDetails({ locale, check }: { locale: (typeof routing.locales)[number]; check: Extract<ReportCheck, { state: "valid" }> }) {
  const [t, tReports] = await Promise.all([
    getTranslations({ locale, namespace: "verify" }),
    getTranslations({ locale, namespace: "reports" }),
  ]);
  const { summary } = check;
  const currency = summary?.currency ?? "LKR";
  const text = await getReportText(locale, currency);
  const timeZone = timeZoneOf(currency);
  const money = (cents: number) => reportMoney(cents, currency, locale);

  const rows: [string, string][] = [
    [t("shop"), check.shop],
    [t("report"), isReportKind(check.kind) ? tReports(`kinds.${check.kind}.name`) : check.kind],
    [t("period"), text.period(check.period, (values) => tReports("doc.range", values))],
    [t("madeOn"), text.day(reportDay(check.madeAt, timeZone))],
  ];
  if (summary) {
    rows.push(
      [t("totalIncome"), money(summary.totalIncomeCents)],
      [t("totalRealProfit"), money(summary.totalRealProfitCents)],
      [t("averageIncome"), money(summary.averageIncomeCents)],
      [t("averageRealProfit"), money(summary.averageRealProfitCents)],
    );
    if (summary.marginPct !== null) rows.push([t("margin"), text.percent(summary.marginPct)]);
    rows.push([t("daysRecorded"), String(summary.daysRecorded)]);
  }

  return (
    <div className="space-y-3">
      <dl className="divide-y divide-current/15 rounded-xl border border-current/15 bg-card/70 text-foreground">
        {rows.map(([label, value]) => (
          <div key={label} className="flex flex-wrap items-baseline justify-between gap-x-4 px-4 py-2.5">
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd className="money font-semibold break-words">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="text-sm font-medium text-pretty">{t("different")}</p>
      <p className="text-sm text-pretty opacity-80">{t("notAudited")}</p>
    </div>
  );
}

function VerifySkeleton() {
  return (
    <div className="grid gap-6 lg:grid-cols-2 lg:gap-x-10" aria-hidden="true">
      <Skeleton className="h-8 w-64" />
      <Skeleton className="h-64 w-full rounded-2xl lg:row-span-2 lg:col-start-2 lg:row-start-1" />
      <Skeleton className="h-32 w-full rounded-2xl lg:col-start-1 lg:row-start-2" />
    </div>
  );
}
