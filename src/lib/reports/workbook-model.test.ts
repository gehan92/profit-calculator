import { describe, expect, it } from "vitest";
import { createDateLabels, type DatesTranslator } from "@/lib/date-labels";
import { monthPeriod } from "@/lib/report-periods";
import en from "@/messages/en.json";
import {
  buildBankReport,
  buildPnlReport,
  buildProductsReport,
  buildYearEndReport,
  type ProductRow,
} from "./pro-report-model";
import {
  buildDailyReport,
  buildExpenseReport,
  buildMonthlyReport,
  buildRealProfitReport,
  totalsFromRow,
  type CategoryRow,
  type PeriodRow,
  type SummaryRow,
} from "./report-model";
import { createReportText } from "./report-text";
import { EMPTY_REPORT_DETAILS } from "./report-details";
import { buildWorkbook, columnLetter, type Cell, type Say, type SheetSpec, type WorkbookInput } from "./workbook-model";
import {
  buildStockBatchProfitReport,
  buildStockCountReport,
  buildStockExpiryReport,
  buildStockLossesReport,
  buildStockMovementReport,
  buildStockOnHandReport,
  buildStockPurchaseReport,
  buildStockSlowReport,
  NO_STOCK_FILTERS,
  type StockReport,
  type StockUnits,
} from "./stock-report-model";
import type { StockMovement } from "@/lib/stock/stock";

const rs = (amount: number) => amount * 100;

/** November 2026, the sample month of spec D10. */
const SUMMARY: SummaryRow = {
  sales: rs(640_000),
  other_income: rs(10_000),
  income: rs(650_000),
  cost_of_sales: rs(450_000),
  operating: rs(108_000),
  owner_costs: rs(20_000),
  hidden_costs: rs(38_000),
  gross_profit: rs(200_000),
  cash_profit: rs(110_000),
  real_profit: rs(72_000),
  entries: 90,
  days_recorded: 26,
};
const SAMPLE = totalsFromRow(SUMMARY);

const category = (over: Partial<CategoryRow> & Pick<CategoryRow, "type" | "total">): CategoryRow => ({
  category_id: null,
  key: null,
  name: null,
  pnl_line: null,
  counts_as: "normal",
  share: null,
  ...over,
});

const CATEGORIES: CategoryRow[] = [
  category({ type: "income", key: "sales", pnl_line: "sales", total: rs(640_000), share: 98.5 }),
  category({ type: "income", key: "other_income", pnl_line: "other_income", total: rs(10_000), share: 1.5 }),
  category({ type: "expense", key: "rent", pnl_line: "operating", total: rs(50_000), share: 8.7 }),
  category({ type: "expense", key: "stock", pnl_line: "cost_of_sales", total: rs(450_000), share: 77.9 }),
  category({ type: "expense", key: "transport", pnl_line: "operating", counts_as: "hidden_cost", total: rs(8_000), share: 1.4 }),
  category({ type: "expense", key: "electricity", pnl_line: "operating", total: rs(40_000), share: 6.9 }),
  category({ type: "expense", key: "family_use", pnl_line: "owner", counts_as: "hidden_cost", total: rs(20_000), share: 3.5 }),
  category({ type: "expense", key: "wastage", pnl_line: "operating", counts_as: "hidden_cost", total: rs(10_000), share: 1.7 }),
];

const month = (period: string, income: number, expenses: number, hidden: number, days: number): PeriodRow => ({
  period: `${period}-01`,
  income: rs(income),
  expenses: rs(expenses),
  hidden_costs: rs(hidden),
  profit: rs(income - expenses),
  days_recorded: days,
});

const MONTHS: PeriodRow[] = [
  month("2026-06", 500_000, 450_000, 30_000, 20),
  month("2026-07", 550_000, 490_000, 30_000, 24),
  month("2026-08", 600_000, 530_000, 35_000, 26),
  month("2026-09", 0, 0, 0, 0),
  month("2026-10", 640_000, 575_000, 38_000, 26),
  month("2026-11", 650_000, 578_000, 38_000, 26),
];

const product = (name: string, qty: number, sales: number, cost: number): ProductRow => ({
  product_id: name,
  name,
  kind: name === "Lifebuoy soap" ? "company" : "own",
  company_name: name === "Lifebuoy soap" ? "Unilever" : null,
  qty,
  sales: rs(sales),
  est_cost: rs(cost),
  profit: rs(sales - cost),
  margin_pct: Math.round(((sales - cost) * 1000) / sales) / 10,
});
const PRODUCTS = [product("Lifebuoy soap", 1000, 110_000, 85_000), product("Rice 5kg", 40.5, 60_000, 50_000), product("Loss maker", 10, 1_000, 1_200)];

/** The English messages: `say` reads `reports.excel` like the real file does. */
const say: Say = (key, values = {}) => {
  const node = key.split(".").reduce<unknown>((acc, part) => (acc as Record<string, unknown>)?.[part], en.reports.excel);
  if (typeof node !== "string") throw new Error(`Missing text reports.excel.${key}`);
  return node.replace(/\{(\w+)\}/g, (_, name: string) => String(values[name]));
};

const datesT: DatesTranslator = (key, values = {}) => {
  const node = key.split(".").reduce<unknown>((acc, part) => (acc as Record<string, unknown>)[part], en.dates);
  return String(node).replace(/\{(\w+)\}/g, (_, name: string) => String(values[name]));
};
const text = createReportText({ locale: "en", currency: "LKR", dates: createDateLabels(datesT), defaultCategoryName: (key) => key.charAt(0).toUpperCase() + key.slice(1) });

function input(report: WorkbookInput["report"], over: Partial<WorkbookInput> = {}): WorkbookInput {
  return {
    report,
    shop: { name: "Kamala Stores", typeLabel: "Shop", currency: "LKR", details: EMPTY_REPORT_DETAILS },
    say,
    text,
    title: "Report",
    periodLabel: "November 2026",
    reportId: "R-7F3A91C2",
    madeAt: "December 1, 2026",
    entries: [],
    entriesCut: false,
    ...over,
  };
}

const pnl = buildPnlReport({
  period: monthPeriod("2026-11"),
  compare: "none",
  comparePeriod: null,
  current: SAMPLE,
  previous: null,
  categories: CATEGORIES,
  previousCategories: null,
});
const productsReport = buildProductsReport({ period: monthPeriod("2026-11"), rows: PRODUCTS, totals: SAMPLE, lowMarginPct: 10 });
const bank = buildBankReport({
  months: 6,
  period: { start: "2026-06-01", end: "2026-11-30" },
  totals: SAMPLE,
  categories: CATEGORIES,
  byMonth: MONTHS,
  startedOn: "2026-05-02",
});
const yearEnd = buildYearEndReport({
  period: { start: "2026-04-01", end: "2027-03-31" },
  startYear: 2026,
  startMonth: 4,
  totals: SAMPLE,
  categories: CATEGORIES,
  byMonth: MONTHS,
  products: productsReport,
});

const ALL = {
  daily: buildDailyReport({ date: "2026-11-14", today: SAMPLE, lastWeek: SAMPLE, categories: CATEGORIES, entries: [] }),
  monthly: buildMonthlyReport({ month: "2026-11", current: SAMPLE, previous: SAMPLE, byDay: [month("2026-11", 650_000, 578_000, 38_000, 1)], categories: CATEGORIES }),
  expenses: buildExpenseReport({ period: monthPeriod("2026-11"), categories: CATEGORIES, previousCategories: CATEGORIES.slice(0, 4), daysRecorded: 26 }),
  real_profit: buildRealProfitReport({ period: monthPeriod("2026-11"), totals: SAMPLE, categories: CATEGORIES }),
  pnl,
  products: productsReport,
  year_end: yearEnd,
  bank,
} as const;

// ---------------------------------------------------------------- a tiny formula checker

/** The number a cell holds, in the unit its formulas use (cents; a percent is a plain ratio). */
function numberOf(cell: Cell | undefined): number {
  if (cell === null || cell === undefined || typeof cell === "string") return 0;
  switch (cell.kind) {
    case "money":
      return cell.cents;
    case "percent":
      return cell.value / 100;
    case "count":
      return cell.value;
    case "formula":
      return cell.as === "percent" ? cell.value / 100 : cell.value;
    case "date":
      return 0;
  }
}

/** Works out a formula from the other cells of its sheet: `SUM(B2:B5)`, `B4+B5`, `IF(B4=0,0,B6/B4)`. */
function evaluate(sheet: SheetSpec, formula: string): number {
  const at = (letter: string, row: number) => {
    const column = [...letter].reduce((total, char) => total * 26 + char.charCodeAt(0) - 64, 0) - 1;
    return numberOf(sheet.rows[row - 2]?.cells[column]);
  };
  const js = formula
    .replace(/SUM\(([A-Z]+)(\d+):[A-Z]+(\d+)\)/g, (_, letter: string, first: string, last: string) => `SUM("${letter}",${first},${last})`)
    .replace(/\b([A-Z]{1,2})(\d+)\b/g, (_, letter: string, row: string) => `at("${letter}",${row})`)
    .replace(/(?<![<>!=])=(?!=)/g, "===");
  const SUM = (letter: string, first: number, last: number) => {
    let total = 0;
    for (let row = first; row <= last; row++) total += at(letter, row);
    return total;
  };
  const IF = (condition: boolean, yes: number, no: number) => (condition ? yes : no);
  return Function("at", "SUM", "IF", "MAX", `return (${js});`)(at, SUM, IF, Math.max) as number;
}

describe("the Excel sheets of every report", () => {
  it("start with Summary, end with Entries, and keep the spec's sheet per section", () => {
    const names = (kind: keyof typeof ALL) => buildWorkbook(input(ALL[kind])).map((sheet) => sheet.name);
    expect(names("daily")).toEqual(["Summary", "Money out", "Entries"]);
    expect(names("monthly")).toEqual(["Summary", "Days", "Money out", "Entries"]);
    expect(names("expenses")).toEqual(["Summary", "Money out", "Entries"]);
    expect(names("real_profit")).toEqual(["Summary", "Real profit", "Entries"]);
    expect(names("pnl")).toEqual(["Summary", "Profit and loss", "Entries"]);
    expect(names("products")).toEqual(["Summary", "Products", "Entries"]);
    expect(names("year_end")).toEqual(["Summary", "Profit and loss", "Months", "Money out", "Products", "Entries"]);
    expect(names("bank")).toEqual(["Summary", "Months", "Profit and loss", "Money out", "Entries"]);
  });

  it("have a formula result equal to what its formula says, on every sheet", () => {
    for (const [kind, report] of Object.entries(ALL)) {
      for (const sheet of buildWorkbook(input(report))) {
        sheet.rows.forEach((row, index) => {
          for (const cell of row.cells) {
            if (cell === null || typeof cell === "string" || cell.kind !== "formula") continue;
            const expected = evaluate(sheet, cell.formula);
            const stored = cell.as === "percent" ? cell.value / 100 : cell.value;
            expect(expected, `${kind} / ${sheet.name} / row ${index + 2}: ${cell.formula}`).toBeCloseTo(stored, 2);
          }
        });
      }
    }
  });
});

describe("the Profit & Loss sheet", () => {
  const sheet = buildWorkbook(input(pnl))[1];
  const rows = sheet.rows.map((row) => row.cells);
  const valueOf = (label: string) => numberOf(rows.find((cells) => cells[0] === label)?.[1]);

  it("gives the spec's table in rupees: income 650,000 … profit kept 72,000", () => {
    expect(valueOf("Total income")).toBe(rs(650_000));
    expect(valueOf("Gross profit")).toBe(rs(200_000));
    expect(valueOf("Total operating expenses")).toBe(-rs(108_000));
    expect(valueOf("Net profit before owner's drawings")).toBe(rs(92_000));
    expect(valueOf("Owner's drawings")).toBe(-rs(20_000));
    expect(valueOf("Profit kept in the business")).toBe(rs(72_000));
    expect(valueOf("Gross margin")).toBeCloseTo(0.3077, 3);
  });

  it("writes the totals as formulas, not as typed numbers", () => {
    const formulaOf = (label: string) => {
      const cell = rows.find((cells) => cells[0] === label)?.[1];
      return cell && typeof cell === "object" && cell.kind === "formula" ? cell.formula : null;
    };
    expect(formulaOf("Total income")).toBe("SUM(B2:B3)");
    expect(formulaOf("Gross profit")).toBe("B4+B5");
    expect(formulaOf("Total operating expenses")).toBe("SUM(B9:B12)");
    expect(formulaOf("Net profit before owner's drawings")).toBe("B6+B13");
    expect(formulaOf("Profit kept in the business")).toBe("B14+B15");
  });

  it("marks a hidden operating cost in its name and draws the last line as final", () => {
    expect(rows.some((cells) => cells[0] === "Transport (hidden cost)")).toBe(true);
    expect(sheet.rows.at(-1)?.tone).toBe("final");
  });

  it("adds a second column for the period it is compared with", () => {
    const compared = buildPnlReport({
      period: monthPeriod("2026-11"),
      compare: "before",
      comparePeriod: monthPeriod("2026-10"),
      current: SAMPLE,
      previous: totalsFromRow({ ...SUMMARY, sales: rs(560_000), income: rs(560_000), other_income: 0, cost_of_sales: rs(400_000), gross_profit: rs(160_000), operating: rs(90_000), real_profit: rs(50_000) }),
      categories: CATEGORIES,
      previousCategories: CATEGORIES,
    });
    const both = buildWorkbook(input(compared))[1];
    expect(both.columns).toHaveLength(3);
    expect(both.columns[2].header).toBe("October 2026");
    expect(numberOf(both.rows.find((row) => row.cells[0] === "Total income")?.cells[2])).toBe(rs(560_000));
  });
});

describe("the other sheets", () => {
  it("Products: totals are SUM formulas; a quantity with decimals stays a number", () => {
    const sheet = buildWorkbook(input(productsReport))[1];
    const total = sheet.rows.at(-1);
    expect(total?.tone).toBe("total");
    expect(total?.cells[3]).toMatchObject({ kind: "formula", formula: "SUM(D2:D4)", as: "count" });
    expect(numberOf(total?.cells[3])).toBeCloseTo(1050.5);
    expect(total?.cells[4]).toMatchObject({ kind: "formula", formula: "SUM(E2:E4)" });
    const soap = sheet.rows[0].cells;
    expect(soap[0]).toBe("Lifebuoy soap");
    expect(numberOf(soap[4])).toBe(rs(110_000));
    expect(numberOf(soap[6])).toBe(rs(25_000));
    expect(numberOf(soap[7])).toBeCloseTo(0.227, 3);
    expect(soap[8]).toBe("OK");
  });

  it("Months: a month with no records shows 0 and the total adds the months up", () => {
    const sheet = buildWorkbook(input(bank))[1];
    expect(sheet.rows).toHaveLength(7);
    expect(sheet.rows[3].cells.slice(1, 3).map(numberOf)).toEqual([0, 0]);
    expect(sheet.rows[6].cells[1]).toMatchObject({ kind: "formula", formula: "SUM(B2:B7)" });
  });

  it("Money out: the Expense report adds a column for the period before", () => {
    const sheet = buildWorkbook(input(ALL.expenses))[1];
    expect(sheet.columns.map((column) => column.header)).toEqual(["Category", "Hidden cost", "Amount", "Share", "Period before", "Change"]);
  });

  it("Entries: one row per entry with a real date, and a note when it is cut", () => {
    const entries = [{ date: "2026-11-14", type: "income" as const, category: "Sales", amountCents: rs(500), note: "Cash" }];
    const sheets = buildWorkbook(input(ALL.daily, { entries, entriesCut: true, shop: { name: "K", typeLabel: "Shop", currency: "LKR", details: { ...EMPTY_REPORT_DETAILS, includeNotes: true } } }));
    const sheet = sheets.at(-1)!;
    expect(sheet.filter).toBe(true);
    expect(sheet.columns.map((column) => column.header)).toEqual(["Date", "Type", "Category", "Amount", "Note"]);
    expect(sheet.rows[0].cells).toEqual([{ kind: "date", iso: "2026-11-14" }, "Money in", "Sales", { kind: "money", cents: rs(500) }, "Cash"]);
    expect(sheet.rows[1]).toMatchObject({ tone: "note", cells: ["Only the first 1 entries are listed here."] });
  });

  it("Entries: leaves the Note column out unless the owner asked for notes", () => {
    const sheet = buildWorkbook(input(ALL.daily)).at(-1)!;
    expect(sheet.columns).toHaveLength(4);
  });
});

describe("the Summary sheet", () => {
  it("lists the shop and the report details, then the key figures", () => {
    const details = { ...EMPTY_REPORT_DETAILS, ownerName: "Kamala", address: "12 Main St\nGalle", phone: "0771234567", registrationNo: "PV 1234" };
    const sheet = buildWorkbook(input(pnl, { title: "Profit & Loss", shop: { name: "Kamala Stores", typeLabel: "Shop", currency: "LKR", details } }))[0];
    const label = (name: string) => sheet.rows.find((row) => row.cells[0] === name)?.cells[1];
    expect(label("Shop")).toBe("Kamala Stores");
    expect(label("Owner")).toBe("Kamala");
    expect(label("Address")).toBe("12 Main St, Galle");
    expect(label("Registration number")).toBe("PV 1234");
    expect(label("Report")).toBe("Profit & Loss");
    expect(label("Report ID")).toBe("R-7F3A91C2");
    expect(numberOf(label("Profit kept in the business"))).toBe(rs(72_000));
  });

  it("leaves out the details the owner did not type, and the ID of an unrecorded report", () => {
    const sheet = buildWorkbook(input(pnl, { reportId: null }))[0];
    const labels = sheet.rows.map((row) => row.cells[0]);
    expect(labels).not.toContain("Owner");
    expect(labels).not.toContain("Report ID");
  });

  it("says what the bank report covers", () => {
    const sheet = buildWorkbook(input(bank))[0];
    const label = (name: string) => sheet.rows.find((row) => row.cells[0] === name)?.cells[1];
    expect(label("Months covered")).toEqual({ kind: "count", value: 6 });
    expect(label("Months with records")).toEqual({ kind: "count", value: 5 });
    expect(label("Recording on Profit Calculator since")).toEqual({ kind: "date", iso: "2026-05-02" });
  });
});

describe("column letters", () => {
  it("count A…Z, AA…", () => {
    expect([0, 1, 25, 26, 27, 51, 52].map(columnLetter)).toEqual(["A", "B", "Z", "AA", "AB", "AZ", "BA"]);
  });
});

// ----------------------------------------------------------------------------- stock reports

const stockUnits = new Map<string, StockUnits>([["urea", { unit: "bag", looseUnit: "kg" }]]);
const stockNames = new Map([["urea", "Urea"]]);
const stockPeriod = monthPeriod("2026-11");

const line = (over: Partial<StockMovement>): StockMovement => ({
  id: 1,
  productId: "urea",
  batchId: "b1",
  kind: "adjust",
  reason: null,
  qty: 0,
  looseQty: 0,
  valueCents: 0,
  amountCents: null,
  entryId: null,
  supplierId: null,
  billNo: null,
  note: null,
  correctsId: null,
  happenedOn: "2026-11-10",
  createdAt: "2026-11-10T08:00:00Z",
  ...over,
});

const damaged = line({ id: 2, reason: "damaged", qty: -2, valueCents: -rs(2_000) });
const counted = line({ id: 9, kind: "count", reason: "count_difference", qty: -1, valueCents: -rs(1_000) });

const STOCK: Record<StockReport["kind"], StockReport> = {
  stock_on_hand: buildStockOnHandReport({
    asOf: "2026-11-14",
    rows: [
      { productId: "urea", name: "Urea", qty: 96, loose: 43, valueCents: rs(30_000) },
      { productId: "seed", name: "Seed", qty: 4, loose: 0, valueCents: rs(10_000) },
    ],
    units: stockUnits,
  }),
  stock_movement: buildStockMovementReport({
    period: stockPeriod,
    filters: NO_STOCK_FILTERS,
    movements: [line({ id: 1, kind: "in", qty: 100, valueCents: rs(100_000), supplierId: "s1" }), damaged],
    truncated: false,
    productNames: stockNames,
    units: stockUnits,
    supplierNames: new Map([["s1", "Lanka Agro"]]),
  }),
  stock_purchases: buildStockPurchaseReport({
    period: stockPeriod,
    rows: [
      { batchId: "b1", productId: "urea", receivedOn: "2026-11-05", qtyIn: 100, unitCostCents: rs(1_000), totalCents: rs(100_000), paidCents: rs(60_000), supplierId: "s1", billNo: "A-7" },
      { batchId: "b2", productId: "urea", receivedOn: "2026-11-09", qtyIn: 10, unitCostCents: rs(1_000), totalCents: rs(10_000), paidCents: rs(10_000), supplierId: null, billNo: null },
    ],
    truncated: false,
    productNames: stockNames,
    units: stockUnits,
    supplierNames: new Map([["s1", "Lanka Agro"]]),
  }),
  stock_batch_profit: buildStockBatchProfitReport({
    period: stockPeriod,
    rows: [
      { batchId: "b1", productId: "urea", product: "Urea", receivedOn: "2026-10-01", unitCostCents: rs(1_000), priceCents: rs(1_500), packsSold: 10, looseSold: 4, salesCents: rs(15_000), costOfSalesCents: rs(10_000), profitCents: rs(5_000) },
      { batchId: "b2", productId: "urea", product: "Urea", receivedOn: "2026-11-05", unitCostCents: rs(1_100), priceCents: rs(1_500), packsSold: 5, looseSold: 0, salesCents: rs(7_500), costOfSalesCents: rs(5_500), profitCents: rs(2_000) },
    ],
    units: stockUnits,
  }),
  stock_slow: buildStockSlowReport({
    asOf: "2026-11-14",
    days: 60,
    rows: [
      { productId: "urea", name: "Urea", qty: 3, loose: 0, valueCents: rs(3_000), lastSold: "2026-08-15" },
      { productId: "seed", name: "Seed", qty: 3, loose: 0, valueCents: rs(500), lastSold: null },
    ],
    units: stockUnits,
  }),
  stock_expiry: buildStockExpiryReport({
    asOf: "2026-11-14",
    days: 30,
    rows: [
      { batchId: "b1", productId: "urea", product: "Urea", expiryDate: "2026-10-30", qty: 5, loose: 0, valueCents: rs(5_000), status: "expired" },
      { batchId: "b2", productId: "urea", product: "Urea", expiryDate: "2026-11-20", qty: 2, loose: 10, valueCents: rs(2_100), status: "soon" },
    ],
    units: stockUnits,
  }),
  stock_losses: buildStockLossesReport({
    period: stockPeriod,
    changes: [
      { movement: damaged, createdBy: "owner-1" },
      { movement: counted, createdBy: "someone-else" },
    ],
    corrected: new Set(),
    ownerId: "owner-1",
    truncated: false,
    productNames: stockNames,
    units: stockUnits,
  }),
  stock_count: buildStockCountReport({
    date: "2026-11-14",
    counts: [{ movement: counted, createdBy: "owner-1", batch: { receivedOn: "2026-10-01" } }],
    history: [{ batchId: "b1", id: 1, qty: 50, loose: 0 }],
    corrected: new Set(),
    ownerId: "owner-1",
    productNames: stockNames,
    units: stockUnits,
  }),
};

const stockLabels = {
  kind: (value: string) => `kind:${value}`,
  reason: (value: string) => `reason:${value}`,
  person: (value: string | null) => `person:${value ?? "unknown"}`,
};

describe("the Excel sheets of the stock reports", () => {
  const sheetsOf = (kind: StockReport["kind"]) => buildWorkbook(input(STOCK[kind], { stockLabels }));

  it("start with Summary, never have an Entries sheet, and keep one sheet per section", () => {
    const names = (kind: StockReport["kind"]) => sheetsOf(kind).map((sheet) => sheet.name);
    expect(names("stock_on_hand")).toEqual(["Summary", "Stock on hand"]);
    expect(names("stock_movement")).toEqual(["Summary", "Movement"]);
    expect(names("stock_purchases")).toEqual(["Summary", "Purchases", "Suppliers"]);
    expect(names("stock_batch_profit")).toEqual(["Summary", "Batch profit"]);
    expect(names("stock_slow")).toEqual(["Summary", "Slow-moving"]);
    expect(names("stock_expiry")).toEqual(["Summary", "Expiry"]);
    expect(names("stock_losses")).toEqual(["Summary", "Losses", "By reason"]);
    expect(names("stock_count")).toEqual(["Summary", "Count"]);
  });

  it("have a formula result equal to what its formula says, on every sheet", () => {
    for (const kind of Object.keys(STOCK) as StockReport["kind"][]) {
      for (const sheet of sheetsOf(kind)) {
        sheet.rows.forEach((row, index) => {
          for (const cell of row.cells) {
            if (cell === null || typeof cell === "string" || cell.kind !== "formula") continue;
            const expected = evaluate(sheet, cell.formula);
            const stored = cell.as === "percent" ? cell.value / 100 : cell.value;
            expect(expected, `${kind} / ${sheet.name} / row ${index + 2}: ${cell.formula}`).toBeCloseTo(stored, 2);
          }
        });
      }
    }
  });

  it("refuse to be made without the names of the kinds, reasons and people", () => {
    expect(() => buildWorkbook(input(STOCK.stock_losses))).toThrow(/stock report needs/i);
  });
});

