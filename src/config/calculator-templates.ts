/**
 * "What do you sell?" starting points for the profit calculator (D1.1,
 * `business_templates`). Each template is a list of cost rows with the amounts
 * left empty (no made-up numbers).
 *
 * The admin edits the real list in the database (`calculator_templates`, Admin →
 * Content). `DEFAULT_TEMPLATES` mirrors the first seed of migration 0013 for the
 * moments the database cannot be reached; `calculator-templates.test.ts` fails if
 * it ever drifts from the SQL.
 */

/** The cost rows the profit calculator always offers as "add another cost" buttons. */
export const PROFIT_CALCULATOR_COSTS = ["stock", "rent", "salary", "electricity", "transport", "other"] as const;

/**
 * Rows a template can add on top of those. Labels for the first five come from
 * `messages` → `categories`, the rest from `calc.profit.costRows`.
 */
export const TEMPLATE_ONLY_COSTS = [
  "wastage",
  "ingredients",
  "water",
  "fuel",
  "repairs",
  "gas",
  "packaging",
  "products_used",
  "cloth",
  "thread_buttons",
  "insurance",
  "lease",
  "delivery",
  "ads",
  "payment_fees",
] as const;

/** Every cost row the profit calculator can show. An unknown key from the database is ignored. */
export const PROFIT_COST_KEYS = [...PROFIT_CALCULATOR_COSTS, ...TEMPLATE_ONLY_COSTS] as const;
export type ProfitCostKey = (typeof PROFIT_COST_KEYS)[number];

/** Rows whose label is already in `messages` → `categories`; the others are in `calc.profit.costRows`. */
const CATEGORY_LABELLED = [...PROFIT_CALCULATOR_COSTS, "wastage", "ingredients", "water", "fuel", "repairs"] as const;
export type CategoryLabelledCost = (typeof CATEGORY_LABELLED)[number];
export type OwnLabelledCost = Exclude<ProfitCostKey, CategoryLabelledCost>;

export function isCategoryLabelled(key: ProfitCostKey): key is CategoryLabelledCost {
  return (CATEGORY_LABELLED as readonly string[]).includes(key);
}

export interface CalculatorTemplate {
  /** "bakery". Its name comes from `messages` → `calc.templates`. */
  key: string;
  costRows: ProfitCostKey[];
}

/** The eight templates that have a name in `messages` → `calc.templates`. */
export const NAMED_TEMPLATES = [
  "grocery",
  "bakery",
  "restaurant",
  "salon",
  "hardware",
  "tailoring",
  "three_wheeler",
  "online_seller",
] as const;
export type NamedTemplate = (typeof NAMED_TEMPLATES)[number];

export function isNamedTemplate(key: string): key is NamedTemplate {
  return (NAMED_TEMPLATES as readonly string[]).includes(key);
}

/** The first eight templates, exactly as in migration 0013. */
export const DEFAULT_TEMPLATES: readonly CalculatorTemplate[] = [
  { key: "grocery", costRows: ["stock", "rent", "electricity", "salary", "transport", "wastage"] },
  { key: "bakery", costRows: ["ingredients", "gas", "packaging", "electricity", "transport"] },
  { key: "restaurant", costRows: ["ingredients", "gas", "salary", "rent", "electricity", "water"] },
  { key: "salon", costRows: ["products_used", "rent", "salary", "electricity", "water"] },
  { key: "hardware", costRows: ["stock", "rent", "salary", "transport", "electricity"] },
  { key: "tailoring", costRows: ["cloth", "thread_buttons", "electricity", "rent"] },
  { key: "three_wheeler", costRows: ["fuel", "repairs", "insurance", "lease"] },
  { key: "online_seller", costRows: ["stock", "delivery", "packaging", "ads", "payment_fees"] },
];

/** A row from `calculator_templates` as the database sends it. */
export interface TemplateRow {
  key: string;
  cost_rows: string[];
  calculator?: string;
  active?: boolean;
  sort?: number;
}

const KNOWN_KEYS: ReadonlySet<string> = new Set(PROFIT_COST_KEYS);

/**
 * Turns database rows into templates for the profit calculator: only active
 * rows for the profit calculator, in the admin's order, keeping the cost rows
 * the calculator knows (once each). A template left with no rows is dropped.
 */
export function parseTemplates(rows: readonly TemplateRow[]): CalculatorTemplate[] {
  return rows
    .filter((row) => (row.active ?? true) && (row.calculator ?? "profit") === "profit")
    .toSorted((a, b) => (a.sort ?? 100) - (b.sort ?? 100))
    .flatMap((row) => {
      const costRows = [...new Set(row.cost_rows)].filter((key): key is ProfitCostKey => KNOWN_KEYS.has(key));
      return costRows.length > 0 ? [{ key: row.key, costRows }] : [];
    });
}

/**
 * Which template a shop's business type starts with (logged-in owners, D1.1).
 * Covers today's five types and the 13 of spec C1.7, so adding the new types
 * needs no change here. A type with no matching template starts with none.
 */
export const TEMPLATE_FOR_BUSINESS_TYPE: Readonly<Record<string, string>> = {
  shop: "grocery",
  grocery: "grocery",
  hardware: "hardware",
  restaurant: "restaurant",
  bakery: "bakery",
  salon: "salon",
  service: "salon",
  clothes: "tailoring",
  transport: "three_wheeler",
};
