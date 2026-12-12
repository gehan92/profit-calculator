"use client";

import { ArrowRightIcon, InboxIcon, PlusIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo } from "react";
import { useQueuedEntries } from "@/components/offline/use-queued-entries";
import { useCategoryCatalog } from "@/components/shop-catalog-context";
import { useDateLabels } from "@/components/use-date-labels";
import { EntryList } from "@/components/my-business/entry-list";
import { TodaySummary } from "@/components/my-business/today-summary";
import { useToday } from "@/components/my-business/use-today";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";
import { addDays, monthOf } from "@/lib/dates";
import { mergeQueuedEntries } from "@/lib/entries/display-entry";
import type { StoredEntry } from "@/lib/entries/entry";
import { EntryBook } from "@/lib/entries/entry-book";
import type { StockCostDay } from "@/lib/entries/stock-costs";
import { dashboardRoutes } from "@/lib/roles";
import type { SaleCost } from "@/lib/stock/load-sale-costs";
import { AddButtons } from "./add-buttons";
import { useEntryDelete } from "./entry-delete-provider";
import { SoldItemsCard } from "./sold-items-card";

interface OwnerHomeProps {
  shopName: string;
  /** This month's and yesterday's entries (the server sends the last ~month). */
  entries: StoredEntry[];
  /** The cost of the stock sold and lost on those days (empty for a shop that keeps no stock). */
  stockCosts: readonly StockCostDay[];
  /** What each stock sale cost, for "What you sold" (empty for a shop that keeps no stock). */
  saleCosts: readonly SaleCost[];
}

/**
 * Owner home (Part C2 wireframe, Part D2 "Home (today)"): today's profit,
 * the change from yesterday, this month's profit, + Income / − Expense and
 * today's records. Empty state: "Add your first sale".
 *
 * "Today" is the phone's date, so the numbers are worked out in the browser
 * from the entries the server loaded, plus records still waiting on this
 * phone to be sent (added offline).
 */
export function OwnerHome({ shopName, entries, stockCosts, saleCosts }: OwnerHomeProps) {
  const t = useTranslations("ownerHome");
  const tBusiness = useTranslations("myBusiness");
  const tEntry = useTranslations("entry");
  const dates = useDateLabels();
  const today = useToday();
  const queued = useQueuedEntries();
  // A record deleted on the Entries screen stays hidden here too while its Undo time runs.
  const { hiddenIds } = useEntryDelete();
  const rows = useMemo(
    () => mergeQueuedEntries(entries, queued).filter((entry) => !(entry.id && hiddenIds.has(entry.id))),
    [entries, queued, hiddenIds],
  );
  const catalog = useCategoryCatalog();
  const book = useMemo(() => new EntryBook(rows, catalog, stockCosts), [rows, catalog, stockCosts]);

  if (today === null) return <OwnerHomeSkeleton />;

  const todayGroup = book.days().find((day) => day.date === today);

  return (
    <div className="space-y-6">
      <PageHeader title={shopName} description={dates.longDay(today)} />

      <TodaySummary
        today={book.forDay(today)}
        yesterday={book.forDay(addDays(today, -1))}
        month={book.forMonth(monthOf(today))}
      />

      <AddButtons />

      <SoldItemsCard entries={rows} saleCosts={saleCosts} today={today} />

      <section aria-labelledby="today-records-title" className="space-y-3">
        {/* Wraps in Sinhala and Tamil, where the link text is long. */}
        <div className="flex flex-wrap items-center justify-between gap-x-3">
          <h2 id="today-records-title" className="text-xl font-semibold">
            {t("todayTitle")}
          </h2>
          {book.size > 0 && (
            <Button asChild variant="ghost" className="-mr-3 h-auto min-h-11 py-2 whitespace-normal">
              <Link href={dashboardRoutes.entries}>
                {t("allRecords")}
                <ArrowRightIcon data-icon="inline-end" aria-hidden="true" />
              </Link>
            </Button>
          )}
        </div>
        {todayGroup ? (
          <EntryList days={[todayGroup]} today={today} entryKey={(entry) => entry.key} />
        ) : (
          <EmptyState
            icon={InboxIcon}
            title={book.size === 0 ? tBusiness("emptyTitle") : t("nothingToday")}
            description={t("emptyBody")}
            action={
              <Button asChild>
                <Link href={`${dashboardRoutes.add}?type=income`}>
                  <PlusIcon data-icon="inline-start" aria-hidden="true" />
                  {tEntry("income")}
                </Link>
              </Button>
            }
          />
        )}
      </section>
    </div>
  );
}

function OwnerHomeSkeleton() {
  return (
    <div className="space-y-6" aria-hidden="true">
      <Skeleton className="h-9 w-56" />
      <Skeleton className="h-40 w-full rounded-2xl" />
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        <Skeleton className="h-32 rounded-2xl" />
        <Skeleton className="h-32 rounded-2xl" />
        <Skeleton className="col-span-2 h-32 rounded-2xl sm:col-span-1" />
      </div>
      <Skeleton className="h-40 w-full rounded-2xl" />
    </div>
  );
}
