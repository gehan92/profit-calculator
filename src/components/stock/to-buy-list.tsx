"use client";

import { ShareIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { ToBuyItem } from "@/lib/stock/to-buy";
import { useStockFormat } from "./use-stock-format";

interface ToBuyListProps {
  items: readonly ToBuyItem[];
  shopName: string;
}

/**
 * The To buy list (spec D11 "Alerts"): every product that is low or has run out, with
 * what was paid the last time and to whom, so the order can be made at once. One tap
 * sends it on WhatsApp (the supplier's number is not needed: the owner picks the chat).
 */
export function ToBuyList({ items, shopName }: ToBuyListProps) {
  const t = useTranslations("stock.toBuy");
  const tBadge = useTranslations("stock.badge");
  const format = useStockFormat();

  if (items.length === 0) {
    return (
      <div className="space-y-2 rounded-2xl border border-dashed p-6 text-center">
        <p className="font-semibold">{t("emptyTitle")}</p>
        <p className="text-sm text-pretty text-muted-foreground">{t("emptyBody")}</p>
      </div>
    );
  }

  /** "Last bought: Rs 10,780 for 1 bag from Lanka Fertilizer, Dec 1". */
  function lastBought(item: ToBuyItem): string | null {
    if (item.lastCostCents === null || item.lastBoughtOn === null) return null;
    const values = { cost: format.money(item.lastCostCents), unit: format.amount(item.unit, 1), date: format.date(item.lastBoughtOn) };
    return item.lastSupplier ? t("lastBought", { ...values, supplier: item.lastSupplier }) : t("lastBoughtNoSupplier", values);
  }

  /** One line of the WhatsApp message. */
  function shareLine(item: ToBuyItem): string {
    const base = item.out ? t("shareOut", { name: item.name }) : t("shareLine", { name: item.name, quantity: format.quantity(item) });
    if (item.lastCostCents === null) return base;
    const cost = format.money(item.lastCostCents);
    return base + (item.lastSupplier ? t("shareLast", { cost, supplier: item.lastSupplier }) : t("shareLastNoSupplier", { cost }));
  }

  const shareText = [t("shareTitle", { shop: shopName }), ...items.map(shareLine)].join("\n");

  return (
    <div className="space-y-4">
      <Button asChild className="h-12 px-5 text-base">
        <a href={`https://wa.me/?text=${encodeURIComponent(shareText)}`} target="_blank" rel="noopener noreferrer">
          <ShareIcon data-icon="inline-start" aria-hidden="true" />
          {t("share")}
        </a>
      </Button>

      <ul className="space-y-3">
        {items.map((item) => {
          const last = lastBought(item);
          return (
            <li key={item.productId} className="space-y-1 rounded-2xl border bg-background p-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold break-words">{item.name}</span>
                <Badge variant="destructive">{item.out ? tBadge("out") : tBadge("low")}</Badge>
              </div>
              {!item.out && <p className="money text-lg">{t("left", { quantity: format.quantity(item) })}</p>}
              <p className="text-sm text-muted-foreground">{last ?? t("neverBought")}</p>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
