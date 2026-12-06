import { getTranslations } from "next-intl/server";
import type { AppLocale } from "@/i18n/config";
import { Link } from "@/i18n/navigation";
import { spacedBankCode } from "@/lib/reports/bank-code";
import { reportDay, timeZoneOf } from "@/lib/reports/report-format";
import type { BankCheck } from "@/lib/reports/report-repository";
import type { ReportText } from "@/lib/reports/report-text";
import { BankCheckSwitch } from "./bank-check-switch";

interface BankCheckListProps {
  locale: AppLocale;
  currency: string;
  checks: readonly BankCheck[];
  text: ReportText;
  /** Only the owner can switch a code off. */
  canSwitch: boolean;
  /** Now, to tell which codes have run out of days. */
  now: Date;
}

/**
 * "Bank check codes" on the Reports page (spec D10): every code made for a Bank-ready
 * report, with the days it covers, when it stops working and a switch to turn it off.
 */
export async function BankCheckList({ locale, currency, checks, text, canSwitch, now }: BankCheckListProps) {
  const t = await getTranslations({ locale, namespace: "reports.bankChecks" });
  const tDoc = await getTranslations({ locale, namespace: "reports.doc" });
  const timeZone = timeZoneOf(currency);
  const dayOf = (iso: string) => text.day(reportDay(iso, timeZone));

  return (
    <section className="space-y-2" aria-labelledby="bank-checks">
      <h2 id="bank-checks" className="text-lg font-semibold">
        {t("title")}
      </h2>
      <p className="text-sm text-muted-foreground">{t("about")}</p>

      {checks.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("empty")}</p>
      ) : (
        <ul className="divide-y rounded-2xl border bg-background">
          {checks.map((check) => {
            const expired = new Date(check.expiresAt) < now;
            const status = check.revoked ? t("statusOff") : expired ? t("statusExpired") : t("statusValid", { date: dayOf(check.expiresAt) });
            return (
              <li key={check.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3">
                <div className="min-w-0 space-y-0.5">
                  <Link href={`/verify/${check.code}`} className="money font-semibold tracking-widest underline-offset-4 hover:underline">
                    {spacedBankCode(check.code)}
                  </Link>
                  <p className="text-sm text-muted-foreground">
                    {text.period(check.period, (values) => tDoc("range", values))} · {t("madeOn", { date: dayOf(check.madeAt) })}
                  </p>
                  <p className="text-sm">{status}</p>
                </div>
                {canSwitch && <BankCheckSwitch id={check.id} off={check.revoked} expired={expired} />}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
