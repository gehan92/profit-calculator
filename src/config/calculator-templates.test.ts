import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  DEFAULT_TEMPLATES,
  PROFIT_COST_KEYS,
  TEMPLATE_FOR_BUSINESS_TYPE,
  parseTemplates,
  type TemplateRow,
} from "./calculator-templates";

/** The seed rows of migration 0013, read from the SQL itself. */
function templatesFromMigration() {
  const sql = readFileSync(join(process.cwd(), "supabase/migrations/0013_calculator_tools.sql"), "utf8");
  const block = sql.slice(sql.indexOf("insert into calculator_templates"));
  const row = /\('(\w+)',\s*'\{([\w,]+)\}',\s*(\d+)\)/g;
  return [...block.matchAll(row)].map(([, key, rows]) => ({ key, costRows: rows.split(",") }));
}

describe("DEFAULT_TEMPLATES", () => {
  it("match the seed of migration 0013 exactly", () => {
    const fromSql = templatesFromMigration();
    expect(fromSql).toHaveLength(8);
    expect(DEFAULT_TEMPLATES.map((t) => ({ key: t.key, costRows: [...t.costRows] }))).toEqual(fromSql);
  });

  it("the bakery has the rows from the spec", () => {
    expect(DEFAULT_TEMPLATES.find((t) => t.key === "bakery")?.costRows).toEqual([
      "ingredients",
      "gas",
      "packaging",
      "electricity",
      "transport",
    ]);
  });

  it("only use cost rows the calculator knows", () => {
    for (const template of DEFAULT_TEMPLATES) {
      for (const row of template.costRows) expect(PROFIT_COST_KEYS).toContain(row);
    }
  });

  it("every business type points to a template that exists", () => {
    const keys = DEFAULT_TEMPLATES.map((t) => t.key);
    for (const key of Object.values(TEMPLATE_FOR_BUSINESS_TYPE)) expect(keys).toContain(key);
  });
});

describe("parseTemplates", () => {
  const row = (overrides: Partial<TemplateRow> = {}): TemplateRow => ({
    key: "bakery",
    cost_rows: ["ingredients", "gas"],
    calculator: "profit",
    active: true,
    sort: 1,
    ...overrides,
  });

  it("keeps the admin's order", () => {
    const result = parseTemplates([row({ key: "b", sort: 2 }), row({ key: "a", sort: 1 })]);
    expect(result.map((t) => t.key)).toEqual(["a", "b"]);
  });

  it("leaves out hidden templates and templates for other calculators", () => {
    expect(parseTemplates([row({ active: false })])).toEqual([]);
    expect(parseTemplates([row({ calculator: "margin" })])).toEqual([]);
  });

  it("ignores cost rows it does not know and repeated rows", () => {
    const result = parseTemplates([row({ cost_rows: ["gas", "nonsense", "gas", "stock"] })]);
    expect(result[0].costRows).toEqual(["gas", "stock"]);
  });

  it("drops a template with no known rows", () => {
    expect(parseTemplates([row({ cost_rows: ["nonsense"] })])).toEqual([]);
  });
});
