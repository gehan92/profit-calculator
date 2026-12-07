"use client";

import { ArrowRightIcon, InboxIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo } from "react";
import { EntryList } from "@/components/my-business/entry-list";
import { useToday } from "@/components/my-business/use-today";
import { useQueuedEntries } from "@/components/offline/use-queued-entries";
import { useCategoryCatalog } from "@/components/shop-catalog-context";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";
import { mergeQueuedEntries } from "@/lib/entries/display-entry";
import type { StoredEntry } from "@/lib/entries/entry";
import { EntryBook } from "@/lib/entries/entry-book";
import { dashboardRoutes } from "@/lib/roles";
import { useEntryDelete } from "./entry-delete-provider";

/**
 * "Today's records" beside Add entry, so a record shows as soon as it is saved
 * (including ones still waiting on this phone). No profit here: Staff add
 * records too, and they never see totals.
 */
export function TodayRecords({ entries }: { entries: StoredEntry[] }) {
  const t = useTranslations("ownerHome");
  const today = useToday();
  const queued = useQueuedEntries();
  const { hiddenIds } = useEntryDelete();
  const catalog = useCategoryCatalog();
  const book = useMemo(
    () =>
      new EntryBook(
        mergeQueuedEntries(entries, queued).filter((entry) => !(entry.id && hiddenIds.has(entry.id))),
        catalog,
        [],
      ),
    [entries, queued, hiddenIds, catalog],
  );

  if (today === null) return <Skeleton aria-hidden="true" className="h-64 w-full rounded-2xl" />;

  const todayGroup = book.days().find((day) => day.date === today);

  return (
    <section aria-labelledby="add-today-title" className="min-w-0 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <h2 id="add-today-title" className="text-lg font-semibold">
          {t("todayTitle")}
        </h2>
        <Button asChild variant="ghost" className="-mr-3 h-auto min-h-11 py-2 whitespace-normal">
          <Link href={dashboardRoutes.entries}>
            {t("allRecords")}
            <ArrowRightIcon data-icon="inline-end" aria-hidden="true" />
          </Link>
        </Button>
      </div>
      {todayGroup ? (
        <EntryList days={[todayGroup]} today={today} entryKey={(entry) => entry.key} showDayProfit={false} />
      ) : (
        <EmptyState icon={InboxIcon} title={t("nothingToday")} />
      )}
    </section>
  );
}
