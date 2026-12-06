"use client";

import { DownloadIcon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";
import { exportStockHistory } from "@/actions/stock-history";
import { Button } from "@/components/ui/button";

/** History → "Download": the lines that match the filters on the screen, as a CSV file (opens in Excel). */
export function HistoryExportButton({ query }: { query: string }) {
  const t = useTranslations("stock.historyScreen");
  const locale = useLocale();
  const [busy, setBusy] = useState(false);

  async function download() {
    if (!navigator.onLine) return toast.error(t("offline"));

    setBusy(true);
    try {
      const result = await exportStockHistory(locale, query);
      if (!result.ok) return toast.error(result.error === "empty" ? t("exportEmpty") : t("exportFailed"));

      const url = URL.createObjectURL(new Blob([result.csv], { type: "text/csv;charset=utf-8" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = result.filename;
      document.body.append(link);
      link.click();
      link.remove();
      // Give the browser a moment to start the download before releasing the file.
      window.setTimeout(() => URL.revokeObjectURL(url), 10_000);

      toast.success(t("exportDone", { count: result.count }));
      if (!result.complete) toast.warning(t("exportTruncated"));
    } catch {
      toast.error(t("exportFailed"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button type="button" variant="outline" className="h-12 bg-background px-5 text-base" onClick={download} disabled={busy}>
      <DownloadIcon data-icon="inline-start" aria-hidden="true" />
      {busy ? t("exporting") : t("export")}
    </Button>
  );
}
