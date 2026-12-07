"use client";

import { useTranslations } from "next-intl";
import { useRef } from "react";
import { toast } from "sonner";
import { addEntry } from "@/actions/entries";
import { sellFromStock } from "@/actions/stock";
import { EntryForm, type SaveExtras, type SaveResult } from "@/components/my-business/entry-form";
import { useToday } from "@/components/my-business/use-today";
import { useCategoryCatalog } from "@/components/shop-catalog-context";
import { useStockError } from "@/components/stock/use-stock-error";
import { Skeleton } from "@/components/ui/skeleton";
import { track } from "@/lib/analytics";
import type { EntryFields, EntryType } from "@/lib/entries/entry";
import { LocalStoreFullError } from "@/lib/local-entry-store";
import { offlineEntryQueue } from "@/lib/offline-queue";
import { can, type MemberRole } from "@/lib/roles";

interface AddEntryPanelProps {
  role: MemberRole;
  initialType: EntryType;
}

/**
 * Add entry for logged-in people (Part D2): saves to the shop with the
 * `addEntry` Server Action, shows "Saved" and stays ready for the next one.
 * Done when an entry takes under 10 seconds (Part G1, Day 8).
 *
 * Offline (Part F4.4): the entry is kept in a queue on this phone, with its
 * `client_id`, and sent by the offline sync once the phone is online again.
 */
export function AddEntryPanel({ role, initialType }: AddEntryPanelProps) {
  const t = useTranslations("addEntry");
  const tEntry = useTranslations("entry");
  const tOffline = useTranslations("offline");
  const stockError = useStockError();
  const today = useToday();
  const catalog = useCategoryCatalog();
  // The id of an entry whose save did not finish. Tapping Save again with the
  // same entry reuses it, so if the first try had reached the server after all
  // (the answer was lost), the entry is still stored once.
  const unfinished = useRef<{ fields: string; clientId: string } | null>(null);

  if (today === null) {
    return <Skeleton aria-hidden="true" className="h-[34rem] w-full rounded-2xl" />;
  }

  /** A short label for analytics: the default key ("stock"), or "custom" for the owner's own category. */
  function analyticsCategory(fields: EntryFields): string {
    return catalog.find(fields.category, fields.type)?.key ?? "custom";
  }

  /** Keeps the entry on this phone until the connection is back. */
  function queueOffline(fields: EntryFields, clientId: string): SaveResult {
    try {
      offlineEntryQueue.add(fields, new Date(), clientId);
    } catch (error) {
      if (!(error instanceof LocalStoreFullError)) throw error;
      toast.error(tOffline("queueFull"));
      return false;
    }
    unfinished.current = null;
    toast.success(tOffline("queued"));
    // Only labels, never the amount or the note (Part F4.6).
    track("entry_added", { type: fields.type, category: analyticsCategory(fields), role, offline: true });
    return "queued";
  }

  /**
   * A sale of a counted product: the stock goes down and the money-in entry is made together, in
   * the database. It needs the internet (the database finds the batch and its cost), so it is never queued.
   */
  async function saveFromStock(fields: EntryFields, extras: SaveExtras): Promise<SaveResult> {
    if (!navigator.onLine || fields.productId === null || fields.quantity === null) {
      toast.error(t("stockNeedsInternet"));
      return false;
    }
    const result = await sellFromStock({
      productId: fields.productId,
      quantity: fields.quantity,
      loose: extras.soldLoose,
      date: fields.entryDate,
      // A typed amount is the price agreed with the customer; otherwise each batch sells at its own price.
      priceCents: extras.amountTyped ? Math.round(fields.amountCents / fields.quantity) : null,
      note: fields.note,
    }).catch(() => null);

    if (!result?.ok) {
      toast.error(stockError(result && !result.ok ? result.error : "saveFailed"));
      return false;
    }
    track("entry_added", { type: "income", category: "sales", role, offline: false });
    track("stock_sale", { loose: extras.soldLoose });
    return true;
  }

  async function save(fields: EntryFields, extras: SaveExtras): Promise<SaveResult> {
    if (extras.fromStock) return saveFromStock(fields, extras);

    const fieldsKey = JSON.stringify(fields);
    const clientId =
      unfinished.current?.fields === fieldsKey ? unfinished.current.clientId : crypto.randomUUID();
    unfinished.current = { fields: fieldsKey, clientId };

    // No connection: go straight to the queue.
    if (!navigator.onLine) return queueOffline(fields, clientId);

    const result = await addEntry(fields, clientId).catch(() => null);
    // The request itself failed (no network, server unreachable): queue it. If it
    // had reached the server, the same client id is stored only once.
    if (result === null) return queueOffline(fields, clientId);

    if (!result.ok) {
      toast.error(
        result.error === "futureDate"
          ? tEntry("futureDate")
          : result.error === "tooMany"
            ? tEntry("tooMany")
            : result.error === "notAllowed"
              ? t("notAllowed")
              : t("saveFailed"),
      );
      return false;
    }

    unfinished.current = null;
    // Only labels, never the amount or the note (Part F4.6).
    track("entry_added", { type: fields.type, category: analyticsCategory(fields), role, offline: false });
    return true;
  }

  return (
    <EntryForm
      today={today}
      onSave={save}
      initialType={initialType}
      autoFocusAmount
      columns
      allowNewCategory={can(role, "manageCategories")}
    />
  );
}
