"use client";

import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useState, type FormEvent, type ReactNode } from "react";
import { useToday } from "@/components/my-business/use-today";
import { useDateLabels } from "@/components/use-date-labels";
import { Button } from "@/components/ui/button";
import { Link, useRouter } from "@/i18n/navigation";
import { addDays, shiftMonth, type IsoDate } from "@/lib/dates";
import { taxYearOf, yearLabel, type Period } from "@/lib/report-periods";
import { BANK_MONTHS, COMPARE_MODES } from "@/lib/reports/pro-report-model";
import { slugOf } from "@/lib/reports/report-kinds";
import { STOCK_DAYS } from "@/lib/reports/stock-report-model";
import { chipOf, chipPeriod, PERIOD_CHIPS, reportQuery, type PeriodChip, type ReportRequest } from "@/lib/reports/report-params";
import { cn } from "@/lib/utils";
import { StockMovementFilters, type StockChoices } from "./stock-movement-filters";

interface ReportPeriodPickerProps {
  request: ReportRequest;
  /** The first month of the shop's tax year (1 = January): the Year-end report moves a tax year at a time. */
  yearStartMonth: number;
  /** Today on the server, until the phone's own date is known. */
  serverToday: IsoDate;
  /** The products and suppliers the Stock movement report can be narrowed to. */
  stockChoices?: StockChoices;
}

const PILL = "inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-medium transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none";
const ARROW = "inline-flex size-11 shrink-0 items-center justify-center rounded-full border bg-background hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none";
const FIELD = "h-11 rounded-xl border border-input bg-background px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30";

type Translator = ReturnType<typeof useTranslations<"reports.period">>;

/** A quick choice: a link that looks pressed when it is the one being shown. */
function Pill({ href, chosen, children }: { href: string; chosen: boolean; children: ReactNode }) {
  return (
    <Link href={href} aria-current={chosen ? "true" : undefined} className={cn(PILL, chosen ? "border-primary bg-primary-soft text-primary" : "bg-background")}>
      {children}
    </Link>
  );
}

/** "‹  November 2026  ›": one step back, what is shown, one step forward. */
function Stepper({ t, previous, next, children }: { t: Translator; previous: string; next: string; children: ReactNode }) {
  return (
    <div className="flex items-center gap-2">
      <Link href={previous} className={ARROW} aria-label={t("previous")}>
        <ChevronLeftIcon aria-hidden="true" className="size-5 rtl:rotate-180" />
      </Link>
      <p className="min-w-0 flex-1 text-center font-semibold" aria-live="polite">
        {children}
      </p>
      <Link href={next} className={ARROW} aria-label={t("next")}>
        <ChevronRightIcon aria-hidden="true" className="size-5 rtl:rotate-180" />
      </Link>
    </div>
  );
}

/**
 * The period of a report (spec D10 "period chips"): one day with arrows for the
 * Daily report, one month with arrows for the Monthly report, the last 6 or 12
 * months for the Bank-ready report, a tax year with arrows for the Year-end
 * report, and Today / This month / Last month / This year / Custom for the others
 * (the Profit & Loss also chooses what it is compared with). "Today" is the
 * phone's own date.
 */
export function ReportPeriodPicker({ request, yearStartMonth, serverToday, stockChoices }: ReportPeriodPickerProps) {
  const t = useTranslations("reports.period");
  const dates = useDateLabels();
  const today = useToday() ?? serverToday;
  const { kind } = request;
  const base = `/dashboard/reports/${slugOf(kind)}`;
  const link = (changes: Partial<ReportRequest>) => `${base}?${reportQuery({ ...request, ...changes })}`;

  switch (kind) {
    case "daily": {
      const yesterday = addDays(today, -1);
      return (
        <nav aria-label={t("label")} className="space-y-3">
          <Stepper t={t} previous={link({ date: addDays(request.date, -1) })} next={link({ date: addDays(request.date, 1) })}>
            {dates.longDay(request.date)}
          </Stepper>
          <div className="flex flex-wrap gap-2">
            <Pill href={link({ date: today })} chosen={request.date === today}>
              {t("today")}
            </Pill>
            <Pill href={link({ date: yesterday })} chosen={request.date === yesterday}>
              {t("yesterday")}
            </Pill>
          </div>
        </nav>
      );
    }

    case "monthly": {
      const thisMonth = today.slice(0, 7);
      const lastMonth = shiftMonth(thisMonth, -1);
      return (
        <nav aria-label={t("label")} className="space-y-3">
          <Stepper t={t} previous={link({ month: shiftMonth(request.month, -1) })} next={link({ month: shiftMonth(request.month, 1) })}>
            {dates.monthYear(request.month)}
          </Stepper>
          <div className="flex flex-wrap gap-2">
            <Pill href={link({ month: thisMonth })} chosen={request.month === thisMonth}>
              {t("thisMonth")}
            </Pill>
            <Pill href={link({ month: lastMonth })} chosen={request.month === lastMonth}>
              {t("lastMonth")}
            </Pill>
          </div>
        </nav>
      );
    }

    case "bank":
      return (
        <nav aria-label={t("label")} className="space-y-2">
          <div className="flex flex-wrap gap-2">
            {BANK_MONTHS.map((months) => (
              <Pill key={months} href={link({ months })} chosen={request.months === months}>
                {t("lastMonths", { count: months })}
              </Pill>
            ))}
          </div>
          <p className="text-sm text-muted-foreground">{t("completeMonths")}</p>
        </nav>
      );

    case "stock_on_hand":
    case "stock_count":
      return <DayPicker t={t} base={base} request={request} today={today} link={link} />;

    case "stock_slow":
    case "stock_expiry":
      return (
        <nav aria-label={t("label")} className="flex flex-wrap gap-2">
          {STOCK_DAYS.map((days) => (
            <Pill key={days} href={link({ days })} chosen={request.days === days}>
              {t(kind === "stock_slow" ? "notSoldFor" : "expiresWithin", { count: days })}
            </Pill>
          ))}
        </nav>
      );

    case "year_end": {
      const thisYear = taxYearOf(today, yearStartMonth).startYear;
      return (
        <nav aria-label={t("label")} className="space-y-3">
          <Stepper t={t} previous={link({ year: request.year - 1 })} next={link({ year: request.year + 1 })}>
            {t("taxYear", { year: yearLabel(request.year, yearStartMonth) })}
          </Stepper>
          <div className="flex flex-wrap gap-2">
            <Pill href={link({ year: thisYear })} chosen={request.year === thisYear}>
              {t("thisTaxYear")}
            </Pill>
            <Pill href={link({ year: thisYear - 1 })} chosen={request.year === thisYear - 1}>
              {t("lastTaxYear")}
            </Pill>
          </div>
        </nav>
      );
    }

    default:
      return (
        <div className="space-y-4">
          <RangePicker t={t} base={base} request={request} today={today} link={link} />
          {kind === "pnl" && <ComparePicker t={t} request={request} link={link} />}
          {kind === "stock_movement" && stockChoices && <StockMovementFilters request={request} choices={stockChoices} />}
        </div>
      );
  }
}

/** A day to look at (stock on hand "as at" a day, a count day): arrows, Today and Yesterday, and any day typed in. */
function DayPicker({ t, base, request, today, link }: RangePickerProps) {
  const router = useRouter();
  const dates = useDateLabels();
  const dayId = useId();
  const [typed, setTyped] = useState(request.date);
  const yesterday = addDays(today, -1);

  function show(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (typed) router.push(`${base}?${reportQuery({ ...request, date: typed })}`);
  }

  return (
    <nav aria-label={t("label")} className="space-y-3">
      <Stepper t={t} previous={link({ date: addDays(request.date, -1) })} next={link({ date: addDays(request.date, 1) })}>
        {dates.longDay(request.date)}
      </Stepper>
      <div className="flex flex-wrap gap-2">
        <Pill href={link({ date: today })} chosen={request.date === today}>
          {t("today")}
        </Pill>
        <Pill href={link({ date: yesterday })} chosen={request.date === yesterday}>
          {t("yesterday")}
        </Pill>
      </div>
      <form onSubmit={show} className="flex flex-wrap items-end gap-3">
        <div className="space-y-1">
          <label htmlFor={dayId} className="block text-sm text-muted-foreground">
            {t("asAt")}
          </label>
          <input id={dayId} type="date" required value={typed} onChange={(event) => setTyped(event.target.value)} className={FIELD} />
        </div>
        <Button type="submit" variant="outline" className="h-11">
          {t("goTo")}
        </Button>
      </form>
    </nav>
  );
}

interface RangePickerProps {
  t: Translator;
  base: string;
  request: ReportRequest;
  today: IsoDate;
  link: (changes: Partial<ReportRequest>) => string;
}

/** Any period: quick choices and a typed-in range. */
function RangePicker({ t, base, request, today, link }: RangePickerProps) {
  const router = useRouter();
  const fromId = useId();
  const toId = useId();
  const { period } = request;
  const [from, setFrom] = useState(period.start);
  const [to, setTo] = useState(period.end);
  const chosen = chipOf(period, today);

  function show(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!from || !to) return;
    const range: Period = from <= to ? { start: from, end: to } : { start: to, end: from };
    router.push(`${base}?${reportQuery({ ...request, period: range })}`);
  }

  return (
    <nav aria-label={t("label")} className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {PERIOD_CHIPS.map((chip: PeriodChip) => (
          <Pill key={chip} href={link({ period: chipPeriod(chip, today) })} chosen={chosen === chip}>
            {t(chip)}
          </Pill>
        ))}
        <span className={cn(PILL, chosen === null ? "border-primary bg-primary-soft text-primary" : "bg-background text-muted-foreground")}>
          {t("custom")}
        </span>
      </div>
      <form onSubmit={show} className="flex flex-wrap items-end gap-3">
        <div className="space-y-1">
          <label htmlFor={fromId} className="block text-sm text-muted-foreground">
            {t("from")}
          </label>
          <input id={fromId} type="date" required value={from} onChange={(event) => setFrom(event.target.value)} className={FIELD} />
        </div>
        <div className="space-y-1">
          <label htmlFor={toId} className="block text-sm text-muted-foreground">
            {t("to")}
          </label>
          <input id={toId} type="date" required value={to} onChange={(event) => setTo(event.target.value)} className={FIELD} />
        </div>
        <Button type="submit" variant="outline" className="h-11">
          {t("show")}
        </Button>
      </form>
    </nav>
  );
}

/** The Profit & Loss: no comparison, the period before, or the same days a year earlier (spec D10 "compare switch"). */
function ComparePicker({ t, request, link }: { t: Translator; request: ReportRequest; link: (changes: Partial<ReportRequest>) => string }) {
  return (
    <div className="space-y-2" role="group" aria-label={t("compareLabel")}>
      <p className="text-sm text-muted-foreground">{t("compareLabel")}</p>
      <div className="flex flex-wrap gap-2">
        {COMPARE_MODES.map((compare) => (
          <Pill key={compare} href={link({ compare })} chosen={request.compare === compare}>
            {t(`compare.${compare}`)}
          </Pill>
        ))}
      </div>
    </div>
  );
}
