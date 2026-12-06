"use client";

import { DownloadIcon, FileSpreadsheetIcon, PrinterIcon, Share2Icon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import { toast } from "sonner";
import { recordReportExport } from "@/actions/reports";
import { Button } from "@/components/ui/button";
import { isAppLocale, LOCALES, LOCALE_LABELS, type AppLocale } from "@/i18n/config";
import { track } from "@/lib/analytics";
import type { ReportKind } from "@/lib/reports/report-kinds";

interface ReportActionsProps {
  locale: AppLocale;
  kind: ReportKind;
  slug: string;
  /** The address query of this report ("month=2026-11"), so every action covers the same days. */
  query: string;
  /** The few lines sent on WhatsApp. */
  shareText: string;
  /** PDF downloads are switched On by the admin. */
  canPdf: boolean;
  /** Excel downloads are switched On and the shop is on Pro. */
  canExcel: boolean;
}

const FILE_TYPES = { pdf: "application/pdf", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" } as const;

/** The first file name in a `Content-Disposition` header, or a plain one. */
function fileNameOf(header: string | null, fallback: string): string {
  const match = header?.match(/filename="([^"]+)"/);
  return match?.[1] ?? fallback;
}

/**
 * The bar under a report (spec D10): Download PDF, Excel (Pro), Share on WhatsApp, Print.
 * The language of the PDF and of the printed page is chosen here (default: the
 * language of the screen). Printing and sharing write down a report ID first;
 * a PDF writes it down on the server.
 */
export function ReportActions({ locale, kind, slug, query, shareText, canPdf, canExcel }: ReportActionsProps) {
  const t = useTranslations("reports.actions");
  const languageId = useId();
  const [language, setLanguage] = useState<AppLocale>(locale);
  const [busy, setBusy] = useState<"pdf" | "xlsx" | "print" | null>(null);

  const base = `/${language}/dashboard/reports/${slug}`;

  async function download(format: "pdf" | "xlsx") {
    setBusy(format);
    try {
      const response = await fetch(`${base}/${format}?${query}`, { headers: { Accept: FILE_TYPES[format] } });
      if (response.status === 429) {
        toast.error(t("busy"));
        return;
      }
      if (!response.ok) throw new Error(`${format} ${response.status}`);

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = fileNameOf(response.headers.get("content-disposition"), `${slug}.${format}`);
      document.body.append(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      track("report_downloaded", { kind, format });
    } catch {
      toast.error(t("failed"));
    } finally {
      setBusy(null);
    }
  }

  async function print() {
    setBusy("print");
    try {
      const result = await recordReportExport({ kind, query, format: "print", language });
      if (!result.ok) throw new Error(result.error);
      track("report_downloaded", { kind, format: "print" });
      // The print page opens the browser's print window by itself once it is drawn.
      window.location.assign(`${base}/print?${query}&rid=${result.id}&print=1`);
    } catch {
      toast.error(t("failed"));
      setBusy(null);
    }
  }

  function shared() {
    track("report_downloaded", { kind, format: "share" });
    // Not waited for: the WhatsApp tab must open straight from the tap.
    void recordReportExport({ kind, query, format: "share", language }).catch(() => undefined);
  }

  return (
    <div role="group" aria-label={t("label")} className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor={languageId} className="text-sm text-muted-foreground">
          {t("language")}
        </label>
        <select
          id={languageId}
          value={language}
          onChange={(event) => isAppLocale(event.target.value) && setLanguage(event.target.value)}
          className="h-11 rounded-xl border border-input bg-background px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
        >
          {LOCALES.map((code) => (
            <option key={code} value={code}>
              {LOCALE_LABELS[code].full}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
        {canPdf && (
          <Button type="button" onClick={() => download("pdf")} disabled={busy !== null} className="sm:min-w-44">
            <DownloadIcon data-icon="inline-start" aria-hidden="true" />
            {busy === "pdf" ? t("preparing") : t("download")}
          </Button>
        )}
        {canExcel && (
          <Button type="button" variant="outline" onClick={() => download("xlsx")} disabled={busy !== null} className="bg-background sm:min-w-44">
            <FileSpreadsheetIcon data-icon="inline-start" aria-hidden="true" />
            {busy === "xlsx" ? t("preparing") : t("excel")}
          </Button>
        )}
        <Button asChild variant="outline" className="bg-background sm:min-w-32">
          <a href={`https://wa.me/?text=${encodeURIComponent(shareText)}`} target="_blank" rel="noopener noreferrer" onClick={shared}>
            <Share2Icon data-icon="inline-start" aria-hidden="true" />
            {t("share")}
          </a>
        </Button>
        <Button type="button" variant="outline" onClick={print} disabled={busy !== null} className="bg-background sm:min-w-32">
          <PrinterIcon data-icon="inline-start" aria-hidden="true" />
          {t("print")}
        </Button>
      </div>
    </div>
  );
}
