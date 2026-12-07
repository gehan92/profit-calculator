import { dashboardRoutes } from "@/lib/roles";

/**
 * The free calculators (Part D1, D1.1), defined once.
 * The home page, navigation, footer, offline list and sitemap all read from this
 * list, so adding a calculator later (EMI...) is one new entry.
 *
 * A calculator with a `feature` is behind an admin switch (D7): while the switch
 * is not On for everybody it shows no link, its page answers 404 and the sitemap
 * leaves it out. Use `getVisibleCalculators()` for anything a visitor sees.
 */
export type CalculatorId = "profit" | "margin" | "price" | "breakEven" | "discount" | "marginVat";

export interface CalculatorDefinition {
  id: CalculatorId;
  /** URL path without the language prefix. Kept stable for SEO. */
  href: `/${string}`;
  /** The feature switch key (D7). Left out for the four calculators that are always on. */
  feature?: string;
}

export const CALCULATORS: readonly CalculatorDefinition[] = [
  { id: "profit", href: "/profit-calculator" },
  { id: "margin", href: "/margin-calculator" },
  { id: "price", href: "/selling-price-calculator" },
  { id: "breakEven", href: "/break-even-calculator" },
  { id: "discount", href: "/discount-calculator", feature: "discount_check" },
  { id: "marginVat", href: "/margin-vat-calculator", feature: "margin_vat" },
];

export function getCalculator(id: CalculatorId): CalculatorDefinition {
  const calculator = CALCULATORS.find((item) => item.id === id);
  if (!calculator) throw new Error(`Unknown calculator: ${id}`);
  return calculator;
}

/** The calculators whose switch is on (or that have none), in the order they are listed. */
export function filterCalculators(
  featureKeys: ReadonlySet<string>,
  calculators: readonly CalculatorDefinition[] = CALCULATORS,
): CalculatorDefinition[] {
  return calculators.filter((calculator) => !calculator.feature || featureKeys.has(calculator.feature));
}

/** The same tool inside the dashboard, so a signed-in person never has to leave it. */
export function dashboardCalculatorHref(calculator: CalculatorDefinition): string {
  return `${dashboardRoutes.calculators}${calculator.href}`;
}

/** The calculator at /dashboard/calculators/<slug>, or `undefined` for any other word. */
export function calculatorFromSlug(slug: string): CalculatorDefinition | undefined {
  return CALCULATORS.find((calculator) => calculator.href === `/${slug}`);
}
