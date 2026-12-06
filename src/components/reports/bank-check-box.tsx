import QRCode from "qrcode";
import { getTranslations } from "next-intl/server";
import type { AppLocale } from "@/i18n/config";
import { spacedBankCode } from "@/lib/reports/bank-code";

/** What the box needs when the report was written down with a check code. */
export interface BankCheckInfo {
  code: string;
  /** The full address of the check page, also drawn as the QR code. */
  url: string;
  /** The day the code stops working, already written in the report's language. */
  validUntil: string;
}

interface BankCheckBoxProps {
  locale: AppLocale;
  /** `null`: the report on the screen has no code yet. */
  check: BankCheckInfo | null;
}

/**
 * The bank check box of the Bank-ready report (spec D10): a QR code and a
 * 10-letter code that open a public page where the bank can see that the paper
 * is real. The code is made when the report is downloaded or printed, so the
 * screen only says that it will be.
 */
export async function BankCheckBox({ locale, check }: BankCheckBoxProps) {
  const t = await getTranslations({ locale, namespace: "reports.bankCheck" });

  if (!check) {
    return (
      <div className="break-inside-avoid rounded-xl border-2 border-dashed border-neutral-400 p-4 text-sm text-neutral-700">
        <p className="font-semibold text-neutral-900">{t("title")}</p>
        <p className="mt-1">{t("comesLater")}</p>
      </div>
    );
  }

  const svg = await QRCode.toString(check.url, { type: "svg", margin: 0, errorCorrectionLevel: "M", color: { dark: "#000000", light: "#ffffff" } });

  return (
    <div className="break-inside-avoid rounded-xl border-2 border-neutral-800 p-4">
      <p className="font-semibold text-neutral-900">{t("title")}</p>
      <div className="mt-3 flex flex-wrap items-center gap-4">
        <div
          role="img"
          aria-label={t("qrLabel")}
          className="size-28 shrink-0 bg-white [&>svg]:size-full"
          // The QR code is made by our own code from our own address: nothing typed by a person goes in.
          dangerouslySetInnerHTML={{ __html: svg }}
        />
        <div className="min-w-0 flex-1 space-y-1 text-sm text-neutral-800">
          <p>{t("how")}</p>
          <p className="money text-2xl font-bold tracking-widest text-neutral-900">{spacedBankCode(check.code)}</p>
          <p className="break-all text-xs text-neutral-700">{check.url}</p>
          <p>{t("validUntil", { date: check.validUntil })}</p>
        </div>
      </div>
      <p className="mt-3 text-xs text-neutral-700">{t("different")}</p>
    </div>
  );
}
