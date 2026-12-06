import { dashboardRoutes } from "@/lib/roles";

/**
 * The 8 stock help pages (spec D11 "Help pages and first-time tour"), in the order a new owner needs
 * them. The `id` names the texts (`stock.help.topics.<id>`), the `slug` is the page address.
 */
export const STOCK_HELP_TOPICS = [
  { id: "start", slug: "how-to-start" },
  { id: "stockIn", slug: "stock-in" },
  { id: "sellByBagOrKg", slug: "selling-by-bag-or-kg" },
  { id: "openPack", slug: "opening-a-pack" },
  { id: "damagedExpired", slug: "damaged-and-expired-stock" },
  { id: "counting", slug: "counting-stock" },
  { id: "payingSuppliers", slug: "paying-suppliers" },
  { id: "readingReports", slug: "reading-the-stock-reports" },
] as const;

export type StockHelpTopic = (typeof STOCK_HELP_TOPICS)[number];
export type StockHelpTopicId = StockHelpTopic["id"];

/** The help topic of a page address, or `undefined` for any other word. */
export function helpTopicFromSlug(slug: string): StockHelpTopic | undefined {
  return STOCK_HELP_TOPICS.find((topic) => topic.slug === slug);
}

/** The topic after this one, or `undefined` after the last. */
export function helpTopicAfter(id: StockHelpTopicId): StockHelpTopic | undefined {
  const index = STOCK_HELP_TOPICS.findIndex((topic) => topic.id === id);
  return STOCK_HELP_TOPICS[index + 1];
}

/** The address of a help page, without the language. */
export function helpPath(topic: StockHelpTopic): string {
  return `${dashboardRoutes.stockHelp}/${topic.slug}`;
}

/** The 3 steps of the tour an owner sees the first time on Stock (spec D11). */
export const STOCK_TOUR_STEPS = ["step1", "step2", "step3"] as const;
