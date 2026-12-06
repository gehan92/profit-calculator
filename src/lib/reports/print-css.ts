/**
 * The footer that is repeated on every page of a printed report or a PDF (spec
 * D10): report ID and the time it was made, "Made from the shop's own records.
 * Not audited.", the "Made with Profit Calculator" line, and "Page 2 of 3". It
 * is written as CSS page margin boxes, so the browser repeats it on each page
 * and counts the pages itself, in the language of the report.
 */

/** A text as a CSS string: quotes and backslashes escaped, line breaks as `\A`. */
export function cssString(text: string): string {
  return `"${text.replaceAll("\\", "\\\\").replaceAll('"', '\\"').replace(/\r?\n/g, "\\A ")}"`;
}

/**
 * "Page {page} of {total}" as a CSS `content` value:
 * `"Page " counter(page) " of " counter(pages)`. The words and their order come
 * from the language's message, so a Tamil or Sinhala footer reads naturally.
 */
export function pageNumberContent(template: string): string {
  const parts: string[] = [];
  let rest = template;

  while (rest.length > 0) {
    const match = /\{(page|total)\}/.exec(rest);
    if (!match) {
      parts.push(cssString(rest));
      break;
    }
    if (match.index > 0) parts.push(cssString(rest.slice(0, match.index)));
    parts.push(match[1] === "page" ? "counter(page)" : "counter(pages)");
    rest = rest.slice(match.index + match[0].length);
  }
  return parts.length > 0 ? parts.join(" ") : '""';
}

export interface PrintCssInput {
  /** "Report ID R-7F3A91C2 · Made November 14, 2026, 10:32" (empty when no ID is known). */
  madeLine: string;
  /** "Made from the shop's own records. Not audited." */
  source: string;
  /** "Made with Profit Calculator"; `null` on a Pro report, which carries no such line. */
  madeWith: string | null;
  /** "Page {page} of {total}". */
  pageOf: string;
}

/** The CSS for the A4 page and its footer. */
export function printPageCss(input: PrintCssInput): string {
  const box = "font-family: var(--font-inter), var(--font-sinhala), var(--font-tamil), sans-serif; font-size: 8pt; color: #404040; white-space: pre-line; vertical-align: top; padding-top: 3mm; width: 62mm;";

  return `
@page {
  size: A4 portrait;
  margin: 14mm 12mm 22mm;
  @bottom-left { content: ${cssString(input.madeLine)}; ${box} }
  @bottom-center { content: ${cssString(input.madeWith ? `${input.source}\n${input.madeWith}` : input.source)}; ${box} text-align: center; }
  @bottom-right { content: ${pageNumberContent(input.pageOf)}; ${box} text-align: right; }
}
@media print {
  html, body { background: #fff !important; }
  .report-paper { border: 0 !important; border-radius: 0 !important; padding: 0 !important; }
}
`.trim();
}
