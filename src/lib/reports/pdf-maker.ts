import "server-only";
import chromium from "@sparticuz/chromium-min";
import puppeteer, { type Browser, type CookieParam } from "puppeteer-core";

/** Thrown when this server cannot make PDFs (no browser configured) or the page could not be drawn. */
export class PdfError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PdfError";
  }
}

/** How long the print page may take to load before the PDF is given up on. */
const PAGE_TIMEOUT_MS = 30_000;

/**
 * Starts the browser that draws the PDF.
 *
 * - On a computer, set `REPORT_CHROME_PATH` to a Chrome or Edge program and that is used.
 * - On Vercel, `CHROMIUM_PACK_URL` is the address of the Chromium pack file
 *   (`chromium-v158.0.0-pack.x64.tar` from github.com/Sparticuz/chromium/releases,
 *   or your own copy of it): it is downloaded once per warm server.
 */
async function launchBrowser(): Promise<Browser> {
  const local = process.env.REPORT_CHROME_PATH;
  if (local) return puppeteer.launch({ executablePath: local, headless: true });

  const pack = process.env.CHROMIUM_PACK_URL;
  if (!pack) throw new PdfError("PDF reports are not set up on this server (CHROMIUM_PACK_URL is missing)");

  chromium.setGraphicsMode = false;
  return puppeteer.launch({
    args: await puppeteer.defaultArgs({ args: chromium.args, headless: "shell" }),
    executablePath: await chromium.executablePath(pack),
    headless: "shell",
  });
}

/** "a=1; b=2" → cookies for one site; the login cookie is sent to that site only. */
function cookiesFor(origin: string, header: string): CookieParam[] {
  const cookies: CookieParam[] = [];
  for (const pair of header.split(/;\s*/)) {
    const at = pair.indexOf("=");
    if (at > 0) cookies.push({ name: pair.slice(0, at), value: pair.slice(at + 1), url: origin });
  }
  return cookies;
}

/**
 * Opens the report's print page in a browser as the same logged-in person and
 * turns it into a PDF (spec D10). The page is the one people print from, so
 * the PDF and the printout are the same; fonts come from the page, so Sinhala
 * and Tamil reports are drawn with the right letters.
 */
export async function makePdf(input: { url: string; cookieHeader: string }): Promise<Uint8Array> {
  const origin = new URL(input.url).origin;
  const browser = await launchBrowser();

  try {
    const page = await browser.newPage();
    await page.setBypassServiceWorker(true);
    // Page-view counting is for people, not for the PDF maker.
    await page.setRequestInterception(true);
    page.on("request", (request) => {
      if (request.url().includes("/_vercel/")) void request.abort();
      else void request.continue();
    });
    await page.setCookie(...cookiesFor(origin, input.cookieHeader));
    await page.emulateMediaType("print");

    const response = await page.goto(input.url, { waitUntil: "networkidle0", timeout: PAGE_TIMEOUT_MS });
    if (!response?.ok()) throw new PdfError(`The report page answered ${response?.status() ?? "nothing"}`);
    // The print page leaves the app when somebody is not allowed in; do not print a login page.
    if (new URL(page.url()).pathname !== new URL(input.url).pathname) throw new PdfError("The report page was not opened");
    await page.evaluate(() => document.fonts.ready);

    return await page.pdf({ preferCSSPageSize: true, printBackground: true });
  } finally {
    await browser.close();
  }
}
