import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { makeWorkbookFile, sheetName } from "./excel-maker";
import type { SheetSpec } from "./workbook-model";

const MADE = new Date("2026-12-01T09:00:00Z");

const STATEMENT: SheetSpec = {
  name: "Profit and loss",
  columns: [
    { header: "Line", width: 40 },
    { header: "November 2026", width: 18, numeric: true },
  ],
  rows: [
    { tone: "plain", cells: ["Sales", { kind: "money", cents: 64_000_000 }] },
    { tone: "plain", cells: ["Other income", { kind: "money", cents: 1_000_000 }] },
    { tone: "total", cells: ["Total income", { kind: "formula", formula: "SUM(B2:B3)", as: "money", value: 65_000_000 }] },
    { tone: "plain", cells: ["Margin", { kind: "percent", value: 30.8 }] },
    { tone: "plain", cells: ["Day", { kind: "date", iso: "2026-11-14" }] },
    { tone: "plain", cells: ["Loss", { kind: "money", cents: -320_000 }] },
    { tone: "final", cells: ["Count", { kind: "count", value: 2.5 }] },
    { tone: "note", cells: ["Made from the shop's own records.", null] },
  ],
};

async function read(sheets: SheetSpec[]) {
  const bytes = await makeWorkbookFile(sheets, { title: "Kamala Stores – Profit & Loss", madeAt: MADE });
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(Buffer.from(bytes) as unknown as ExcelJS.Buffer);
  return workbook;
}

describe("the Excel file", () => {
  it("is a real .xlsx with the title and the maker in its properties", async () => {
    const workbook = await read([STATEMENT]);
    expect(workbook.title).toBe("Kamala Stores – Profit & Loss");
    expect(workbook.creator).toBe("Profit Calculator");
    expect(workbook.worksheets.map((sheet) => sheet.name)).toEqual(["Profit and loss"]);
  });

  it("keeps amounts as numbers in whole rupees, with the bracket format for a loss", async () => {
    const sheet = (await read([STATEMENT])).getWorksheet("Profit and loss")!;
    expect(sheet.getCell("B2").value).toBe(640_000);
    expect(sheet.getCell("B2").numFmt).toBe("#,##0;(#,##0)");
    expect(sheet.getCell("B7").value).toBe(-3_200);
    expect(sheet.getCell("B7").numFmt).toBe("#,##0;(#,##0)");
  });

  it("writes a total as a SUM formula that also carries its result", async () => {
    const sheet = (await read([STATEMENT])).getWorksheet("Profit and loss")!;
    expect(sheet.getCell("B4").value).toEqual({ formula: "SUM(B2:B3)", result: 650_000 });
  });

  it("writes a percent, a date and a count the way Excel shows them", async () => {
    const sheet = (await read([STATEMENT])).getWorksheet("Profit and loss")!;
    expect(sheet.getCell("B5").value).toBeCloseTo(0.308);
    expect(sheet.getCell("B5").numFmt).toBe("0.0%");
    expect(sheet.getCell("B6").value).toEqual(new Date("2026-11-14T00:00:00Z"));
    expect(sheet.getCell("B6").numFmt).toBe("yyyy-mm-dd");
    expect(sheet.getCell("B8").value).toBe(2.5);
    expect(sheet.getCell("B8").numFmt).toBe("#,##0.###");
  });

  it("freezes the header row and sets the page up for A4, one page wide", async () => {
    const sheet = (await read([STATEMENT])).getWorksheet("Profit and loss")!;
    expect(sheet.views[0]).toMatchObject({ state: "frozen", ySplit: 1 });
    expect(sheet.pageSetup).toMatchObject({ paperSize: 9, orientation: "portrait", fitToPage: true, fitToWidth: 1, fitToHeight: 0 });
    expect(sheet.getCell("A1").font?.bold).toBe(true);
    expect(sheet.getCell("A4").font?.bold).toBe(true);
  });

  it("shows cents on a sheet that has any, and only then", async () => {
    const withCents: SheetSpec = { ...STATEMENT, name: "Cents", rows: [{ tone: "plain", cells: ["Tea", { kind: "money", cents: 1_250 }] }] };
    const sheet = (await read([withCents])).getWorksheet("Cents")!;
    expect(sheet.getCell("B2").value).toBe(12.5);
    expect(sheet.getCell("B2").numFmt).toBe("#,##0.00;(#,##0.00)");
  });

  it("turns a sheet with many columns to landscape and adds filter arrows when asked", async () => {
    const wide: SheetSpec = {
      name: "Entries",
      filter: true,
      columns: Array.from({ length: 6 }, (_, index) => ({ header: `C${index}`, width: 10 })),
      rows: [{ tone: "plain", cells: ["a", "b", "c", "d", "e", "f"] }],
    };
    const sheet = (await read([wide])).getWorksheet("Entries")!;
    expect(sheet.pageSetup.orientation).toBe("landscape");
    expect(sheet.autoFilter).toBeTruthy();
  });
});

describe("sheet names", () => {
  it("drop the letters Excel refuses and stop at 31 characters", () => {
    expect(sheetName("Profit/Loss: [2026]?", new Set())).toBe("Profit Loss 2026");
    expect(sheetName("x".repeat(40), new Set())).toHaveLength(31);
    expect(sheetName("///", new Set())).toBe("Sheet");
  });

  it("never repeat, whatever the case", () => {
    const taken = new Set<string>();
    expect(sheetName("Money out", taken)).toBe("Money out");
    expect(sheetName("money OUT", taken)).toBe("money OUT 2");
    expect(sheetName("Money out", taken)).toBe("Money out 3");
    const long = "y".repeat(31);
    expect(sheetName(long, taken)).toBe(long);
    expect(sheetName(long, taken)).toHaveLength(31);
  });
});
