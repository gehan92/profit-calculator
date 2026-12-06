import { describe, expect, it } from "vitest";
import { cssString, pageNumberContent, printPageCss } from "./print-css";

describe("text in CSS", () => {
  it("escapes quotes, backslashes and line breaks", () => {
    expect(cssString('Shop "A"')).toBe('"Shop \\"A\\""');
    expect(cssString("a\\b")).toBe('"a\\\\b"');
    expect(cssString("one\ntwo")).toBe('"one\\A two"');
  });

  it("cannot be used to break out of the string", () => {
    const evil = '"; } body { display: none } /*';
    const css = cssString(evil);
    expect(css.startsWith('"')).toBe(true);
    // Every quote inside is escaped, so the value stays one string.
    expect(css.slice(1, -1).replace(/\\"/g, "")).not.toContain('"');
  });
});

describe("the page number", () => {
  it("counts the page and the pages around the language's own words", () => {
    expect(pageNumberContent("Page {page} of {total}")).toBe('"Page " counter(page) " of " counter(pages)');
  });

  it("follows a different order and keeps a trailing word", () => {
    expect(pageNumberContent("{page} / {total} පිටු")).toBe('counter(page) " / " counter(pages) " පිටු"');
  });

  it("works with no numbers at all", () => {
    expect(pageNumberContent("Pages")).toBe('"Pages"');
    expect(pageNumberContent("")).toBe('""');
  });
});

describe("the page rules", () => {
  const css = printPageCss({
    madeLine: "Report ID R-7F3A91C2 · Made November 14, 2026, 10:32",
    source: "Made from the shop's own records. Not audited.",
    madeWith: "Made with Profit Calculator",
    pageOf: "Page {page} of {total}",
  });

  it("is an A4 page with the footer in the margin", () => {
    expect(css).toContain("size: A4 portrait");
    expect(css).toContain("@bottom-left");
    expect(css).toContain("@bottom-center");
    expect(css).toContain('content: "Page " counter(page) " of " counter(pages)');
  });

  it("puts the ID, the disclaimer and the made-with line in the footer", () => {
    expect(css).toContain("R-7F3A91C2");
    expect(css).toContain("Not audited.");
    expect(css).toContain("Made with Profit Calculator");
  });

  it("leaves the made-with line out of a Pro report, and keeps the disclaimer", () => {
    const pro = printPageCss({
      madeLine: "Report ID R-7F3A91C2",
      source: "Made from the shop's own records. Not audited.",
      madeWith: null,
      pageOf: "Page {page} of {total}",
    });
    expect(pro).toContain("Not audited.");
    expect(pro).not.toContain("Made with");
    expect(pro).not.toContain("undefined");
    expect(pro).not.toContain("null");
  });
});
