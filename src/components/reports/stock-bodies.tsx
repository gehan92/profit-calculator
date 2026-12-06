import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import type { AppLocale } from "@/i18n/config";
import type { ReportText } from "@/lib/reports/report-text";
import type {
  StockBatchProfitReport,
  StockCountReport,
  StockExpiryLine,
  StockExpiryReport,
  StockLossesReport,
  StockMovementReport,
  StockOnHandReport,
  StockPerson,
  StockPurchaseReport,
  StockReport,
  StockSlowReport,
} from "@/lib/reports/stock-report-model";
import { cn } from "@/lib/utils";
import { CELL, Figure, HEAD_CELL, NUM_CELL, NUM_HEAD_CELL, ReportSection, ReportTable, amountClass } from "./report-parts";

interface BodyProps<Report extends StockReport> {
  locale: AppLocale;
  text: ReportText;
  report: Report;
}

const SENTENCE = "text-lg font-medium text-pretty text-neutral-900";
const NOTE = "text-sm text-neutral-700";
const TOTAL_CELL = "border-t-2 border-neutral-700 px-2 py-2 font-bold";
const TOTAL_NUM_CELL = "money border-t-2 border-neutral-700 px-2 py-2 text-end font-bold whitespace-nowrap";

/** A small line under a name in a table: the supplier, the bill, a note. */
function Sub({ children }: { children: ReactNode }) {
  return <span className="block text-xs break-words text-neutral-600">{children}</span>;
}

/** The body of one of the 8 stock reports (spec D11 "Stock reports"). */
export async function StockBody({ locale, text, report }: BodyProps<StockReport>) {
  switch (report.kind) {
    case "stock_on_hand":
      return <OnHandBody locale={locale} text={text} report={report} />;
    case "stock_movement":
      return <MovementBody locale={locale} text={text} report={report} />;
    case "stock_purchases":
      return <PurchasesBody locale={locale} text={text} report={report} />;
    case "stock_batch_profit":
      return <BatchProfitBody locale={locale} text={text} report={report} />;
    case "stock_slow":
      return <SlowBody locale={locale} text={text} report={report} />;
    case "stock_expiry":
      return <ExpiryBody locale={locale} text={text} report={report} />;
    case "stock_losses":
      return <LossesBody locale={locale} text={text} report={report} />;
    case "stock_count":
      return <CountBody locale={locale} text={text} report={report} />;
  }
}

// ------------------------------------------------------------------------ 1. stock on hand

async function OnHandBody({ locale, text, report }: BodyProps<StockOnHandReport>) {
  const t = await getTranslations({ locale, namespace: "reports.stock" });
  return (
    <div className="space-y-5">
      <p className={SENTENCE}>
        {t("onHand.sentence", { count: report.lines.length, date: text.day(report.asOf), value: text.money(report.totalValueCents) })}
      </p>

      {report.lines.length > 0 && (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Figure label={t("onHand.totalValue")} value={text.money(report.totalValueCents)} strong />
            <Figure label={t("onHand.products")} value={String(report.lines.length)} />
          </div>

          <ReportSection title={t("onHand.title")}>
            <ReportTable caption={t("onHand.title")}>
              <thead>
                <tr>
                  <th scope="col" className={HEAD_CELL}>{t("cols.product")}</th>
                  <th scope="col" className={NUM_HEAD_CELL}>{t("cols.quantity")}</th>
                  <th scope="col" className={NUM_HEAD_CELL}>{t("cols.value")}</th>
                  <th scope="col" className={NUM_HEAD_CELL}>{t("cols.share")}</th>
                </tr>
              </thead>
              <tbody>
                {report.lines.map((line) => (
                  <tr key={line.productId} className="break-inside-avoid">
                    <td className={cn(CELL, "font-medium break-words")}>{line.name}</td>
                    <td className={NUM_CELL}>{text.stock(line)}</td>
                    <td className={NUM_CELL}>{text.amount(line.valueCents)}</td>
                    <td className={NUM_CELL}>{text.percent(line.sharePct)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row" colSpan={2} className={cn(TOTAL_CELL, "text-start")}>{t("cols.total")}</th>
                  <td className={TOTAL_NUM_CELL}>{text.amount(report.totalValueCents)}</td>
                  <td className={TOTAL_NUM_CELL} />
                </tr>
              </tfoot>
            </ReportTable>
          </ReportSection>
          <p className={NOTE}>{t("valuesNote")}</p>
        </>
      )}
    </div>
  );
}

// ----------------------------------------------------------------------- 2. stock movement

async function MovementBody({ locale, text, report }: BodyProps<StockMovementReport>) {
  const [t, tStock] = await Promise.all([
    getTranslations({ locale, namespace: "reports.stock" }),
    getTranslations({ locale, namespace: "stock" }),
  ]);
  const { filters } = report;
  const chosen = [filters.kind ? tStock(`kind.${filters.kind}`) : null, filters.reason ? tStock(`reason.${filters.reason}`) : null].filter(Boolean);

  return (
    <div className="space-y-5">
      <p className={SENTENCE}>
        {t("movement.sentence", { count: report.lines.length, received: text.money(report.receivedCents), sold: text.money(report.soldCents), cost: text.money(report.soldCostCents) })}
      </p>
      {(chosen.length > 0 || filters.product || filters.supplier) && (
        <p className={NOTE}>{t("movement.filtered", { filters: [...chosen, filters.product ? t("movement.oneProduct") : null, filters.supplier ? t("movement.oneSupplier") : null].filter(Boolean).join(" · ") })}</p>
      )}

      {report.lines.length > 0 && (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Figure label={t("movement.received")} value={text.money(report.receivedCents)} />
            <Figure label={t("movement.soldCost")} value={text.money(report.soldCostCents)} />
            <Figure label={t("movement.soldFor")} value={text.money(report.soldCents)} />
            <Figure label={t("movement.losses")} value={text.money(report.lossesCents)} />
          </div>

          <ReportSection title={t("movement.title")}>
            <ReportTable caption={t("movement.title")}>
              <thead>
                <tr>
                  <th scope="col" className={HEAD_CELL}>{t("cols.date")}</th>
                  <th scope="col" className={HEAD_CELL}>{t("cols.product")}</th>
                  <th scope="col" className={NUM_HEAD_CELL}>{t("cols.quantity")}</th>
                  <th scope="col" className={NUM_HEAD_CELL}>{t("cols.value")}</th>
                  <th scope="col" className={NUM_HEAD_CELL}>{t("cols.soldFor")}</th>
                </tr>
              </thead>
              <tbody>
                {report.lines.map((line) => (
                  <tr key={line.id} className="break-inside-avoid">
                    <td className={cn(CELL, "whitespace-nowrap")}>{text.shortDay(line.date)}</td>
                    <td className={CELL}>
                      <span className="font-medium break-words">{line.productName}</span>
                      <Sub>
                        {tStock(`kind.${line.kind}`)}
                        {line.reason ? ` · ${tStock(`reason.${line.reason}`)}` : ""}
                        {line.supplierName ? ` · ${line.supplierName}` : ""}
                        {line.billNo ? ` · ${t("movement.bill", { no: line.billNo })}` : ""}
                        {line.correctsId !== null ? ` · ${t("movement.corrects", { id: line.correctsId })}` : ""}
                      </Sub>
                      {line.note && <Sub>{line.note}</Sub>}
                    </td>
                    <td className={NUM_CELL}>{text.stockChange(line)}</td>
                    <td className={cn(NUM_CELL, amountClass(line.valueCents))}>{text.amount(line.valueCents)}</td>
                    <td className={NUM_CELL}>{line.soldCents === null ? "" : text.amount(line.soldCents)}</td>
                  </tr>
                ))}
              </tbody>
            </ReportTable>
          </ReportSection>
          {report.truncated && <p className={NOTE}>{t("movement.truncated", { count: report.lines.length })}</p>}
          <p className={NOTE}>{t("valuesNote")}</p>
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------- 3. purchase report

async function PurchasesBody({ locale, text, report }: BodyProps<StockPurchaseReport>) {
  const t = await getTranslations({ locale, namespace: "reports.stock" });

  return (
    <div className="space-y-5">
      <p className={SENTENCE}>
        {t("purchases.sentence", { loads: report.lines.length, total: text.money(report.totalCents), owed: text.money(report.owedCents) })}
      </p>

      {report.lines.length > 0 && (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Figure label={t("purchases.bought")} value={text.money(report.totalCents)} strong />
            <Figure label={t("purchases.paid")} value={text.money(report.paidCents)} />
            <Figure label={t("purchases.owed")} value={text.money(report.owedCents)} />
          </div>

          <ReportSection title={t("purchases.bySupplier")}>
            <ReportTable caption={t("purchases.bySupplier")}>
              <thead>
                <tr>
                  <th scope="col" className={HEAD_CELL}>{t("cols.supplier")}</th>
                  <th scope="col" className={NUM_HEAD_CELL}>{t("cols.loads")}</th>
                  <th scope="col" className={NUM_HEAD_CELL}>{t("cols.total")}</th>
                  <th scope="col" className={NUM_HEAD_CELL}>{t("cols.paid")}</th>
                  <th scope="col" className={NUM_HEAD_CELL}>{t("cols.owed")}</th>
                </tr>
              </thead>
              <tbody>
                {report.suppliers.map((supplier) => (
                  <tr key={supplier.supplierId ?? "none"} className="break-inside-avoid">
                    <td className={cn(CELL, "font-medium break-words")}>{supplier.name ?? t("noSupplier")}</td>
                    <td className={NUM_CELL}>{supplier.loads}</td>
                    <td className={NUM_CELL}>{text.amount(supplier.totalCents)}</td>
                    <td className={NUM_CELL}>{text.amount(supplier.paidCents)}</td>
                    <td className={NUM_CELL}>{text.amount(supplier.owedCents)}</td>
                  </tr>
                ))}
              </tbody>
            </ReportTable>
          </ReportSection>

          <ReportSection title={t("purchases.loads")}>
            <ReportTable caption={t("purchases.loads")}>
              <thead>
                <tr>
                  <th scope="col" className={HEAD_CELL}>{t("cols.date")}</th>
                  <th scope="col" className={HEAD_CELL}>{t("cols.product")}</th>
                  <th scope="col" className={NUM_HEAD_CELL}>{t("cols.costEach")}</th>
                  <th scope="col" className={NUM_HEAD_CELL}>{t("cols.total")}</th>
                  <th scope="col" className={NUM_HEAD_CELL}>{t("cols.owed")}</th>
                </tr>
              </thead>
              <tbody>
                {report.lines.map((line) => (
                  <tr key={line.batchId} className="break-inside-avoid">
                    <td className={cn(CELL, "whitespace-nowrap")}>{text.shortDay(line.date)}</td>
                    <td className={CELL}>
                      <span className="font-medium break-words">{line.productName}</span>
                      <Sub>
                        {text.stock({ qty: line.qty, loose: 0, unit: line.unit, looseUnit: null })}
                        {line.supplierName ? ` · ${line.supplierName}` : ""}
                        {line.billNo ? ` · ${t("movement.bill", { no: line.billNo })}` : ""}
                      </Sub>
                    </td>
                    <td className={NUM_CELL}>{text.amount(line.unitCostCents)}</td>
                    <td className={NUM_CELL}>{text.amount(line.totalCents)}</td>
                    <td className={NUM_CELL}>{line.owedCents > 0 ? text.amount(line.owedCents) : "–"}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row" colSpan={3} className={cn(TOTAL_CELL, "text-start")}>{t("cols.total")}</th>
                  <td className={TOTAL_NUM_CELL}>{text.amount(report.totalCents)}</td>
                  <td className={TOTAL_NUM_CELL}>{text.amount(report.owedCents)}</td>
                </tr>
              </tfoot>
            </ReportTable>
          </ReportSection>
          {report.truncated && <p className={NOTE}>{t("movement.truncated", { count: report.lines.length })}</p>}
          <p className={NOTE}>{t("purchases.note")}</p>
        </>
      )}
    </div>
  );
}

// --------------------------------------------------------------------------- 4. batch profit

async function BatchProfitBody({ locale, text, report }: BodyProps<StockBatchProfitReport>) {
  const t = await getTranslations({ locale, namespace: "reports.stock" });
  return (
    <div className="space-y-5">
      <p className={SENTENCE}>
        {t("batchProfit.sentence", { count: report.lines.length, profit: text.money(report.profitCents), sales: text.money(report.salesCents) })}
      </p>

      {report.lines.length > 0 && (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Figure label={t("batchProfit.sales")} value={text.money(report.salesCents)} />
            <Figure label={t("batchProfit.cost")} value={text.money(report.costCents)} />
            <Figure label={t("batchProfit.profit")} value={text.money(report.profitCents)} cents={report.profitCents} strong />
            {report.marginPct !== null && <Figure label={t("batchProfit.margin")} value={text.percent(report.marginPct)} />}
          </div>

          <ReportSection title={t("batchProfit.title")}>
            <ReportTable caption={t("batchProfit.title")}>
              <thead>
                <tr>
                  <th scope="col" className={HEAD_CELL}>{t("cols.batch")}</th>
                  <th scope="col" className={NUM_HEAD_CELL}>{t("cols.sales")}</th>
                  <th scope="col" className={NUM_HEAD_CELL}>{t("cols.cost")}</th>
                  <th scope="col" className={NUM_HEAD_CELL}>{t("cols.profit")}</th>
                  <th scope="col" className={NUM_HEAD_CELL}>{t("cols.margin")}</th>
                </tr>
              </thead>
              <tbody>
                {report.lines.map((line) => (
                  <tr key={line.batchId} className="break-inside-avoid">
                    <td className={CELL}>
                      <span className="font-medium break-words">{line.productName}</span>
                      <Sub>{t("batchProfit.received", { date: text.shortDay(line.receivedOn) })}</Sub>
                      <Sub>{t("batchProfit.sold", { quantity: text.stock({ qty: line.packsSold, loose: line.looseSold, unit: line.unit, looseUnit: line.looseUnit }) })}</Sub>
                    </td>
                    <td className={NUM_CELL}>{text.amount(line.salesCents)}</td>
                    <td className={NUM_CELL}>{text.amount(line.costCents)}</td>
                    <td className={cn(NUM_CELL, amountClass(line.profitCents))}>{text.amount(line.profitCents)}</td>
                    <td className={cn(NUM_CELL, amountClass(line.profitCents))}>{line.marginPct === null ? "–" : text.percent(line.marginPct)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row" className={cn(TOTAL_CELL, "text-start")}>{t("cols.total")}</th>
                  <td className={TOTAL_NUM_CELL}>{text.amount(report.salesCents)}</td>
                  <td className={TOTAL_NUM_CELL}>{text.amount(report.costCents)}</td>
                  <td className={cn(TOTAL_NUM_CELL, amountClass(report.profitCents))}>{text.amount(report.profitCents)}</td>
                  <td className={TOTAL_NUM_CELL}>{report.marginPct === null ? "–" : text.percent(report.marginPct)}</td>
                </tr>
              </tfoot>
            </ReportTable>
          </ReportSection>
          <p className={NOTE}>{t("batchProfit.note")}</p>
        </>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ 5. slow-moving stock

async function SlowBody({ locale, text, report }: BodyProps<StockSlowReport>) {
  const t = await getTranslations({ locale, namespace: "reports.stock" });
  return (
    <div className="space-y-5">
      <p className={SENTENCE}>{t("slow.sentence", { count: report.lines.length, days: report.days, value: text.money(report.stuckCents) })}</p>

      {report.lines.length > 0 && (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Figure label={t("slow.stuck")} value={text.money(report.stuckCents)} strong />
            <Figure label={t("slow.products")} value={String(report.lines.length)} />
          </div>

          <ReportSection title={t("slow.title", { days: report.days })}>
            <ReportTable caption={t("slow.title", { days: report.days })}>
              <thead>
                <tr>
                  <th scope="col" className={HEAD_CELL}>{t("cols.product")}</th>
                  <th scope="col" className={NUM_HEAD_CELL}>{t("cols.quantity")}</th>
                  <th scope="col" className={NUM_HEAD_CELL}>{t("cols.value")}</th>
                  <th scope="col" className={NUM_HEAD_CELL}>{t("cols.lastSold")}</th>
                </tr>
              </thead>
              <tbody>
                {report.lines.map((line) => (
                  <tr key={line.productId} className="break-inside-avoid">
                    <td className={cn(CELL, "font-medium break-words")}>{line.name}</td>
                    <td className={NUM_CELL}>{text.stock(line)}</td>
                    <td className={NUM_CELL}>{text.amount(line.valueCents)}</td>
                    <td className={NUM_CELL}>
                      {line.lastSold === null ? t("neverSold") : text.shortDay(line.lastSold)}
                      {line.daysSince !== null && <Sub>{t("slow.daysAgo", { days: line.daysSince })}</Sub>}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row" colSpan={2} className={cn(TOTAL_CELL, "text-start")}>{t("cols.total")}</th>
                  <td className={TOTAL_NUM_CELL}>{text.amount(report.stuckCents)}</td>
                  <td className={TOTAL_NUM_CELL} />
                </tr>
              </tfoot>
            </ReportTable>
          </ReportSection>
          <p className={NOTE}>{t("slow.note")}</p>
        </>
      )}
    </div>
  );
}

// ------------------------------------------------------------------------- 6. expiry report

async function ExpiryBody({ locale, text, report }: BodyProps<StockExpiryReport>) {
  const t = await getTranslations({ locale, namespace: "reports.stock" });
  const section = (title: string, lines: readonly StockExpiryLine[], total: number) => (
    <ReportSection title={title}>
      <ReportTable caption={title}>
        <thead>
          <tr>
            <th scope="col" className={HEAD_CELL}>{t("cols.product")}</th>
            <th scope="col" className={NUM_HEAD_CELL}>{t("cols.expires")}</th>
            <th scope="col" className={NUM_HEAD_CELL}>{t("cols.quantity")}</th>
            <th scope="col" className={NUM_HEAD_CELL}>{t("cols.value")}</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((line) => (
            <tr key={line.batchId} className="break-inside-avoid">
              <td className={cn(CELL, "font-medium break-words")}>{line.productName}</td>
              <td className={NUM_CELL}>
                {text.shortDay(line.expiryDate)}
                <Sub>{line.daysLeft < 0 ? t("expiry.daysAgo", { days: -line.daysLeft }) : line.daysLeft === 0 ? t("expiry.today") : t("expiry.inDays", { days: line.daysLeft })}</Sub>
              </td>
              <td className={NUM_CELL}>{text.stock(line)}</td>
              <td className={NUM_CELL}>{text.amount(line.valueCents)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row" colSpan={3} className={cn(TOTAL_CELL, "text-start")}>{t("cols.total")}</th>
            <td className={TOTAL_NUM_CELL}>{text.amount(total)}</td>
          </tr>
        </tfoot>
      </ReportTable>
    </ReportSection>
  );

  return (
    <div className="space-y-5">
      <p className={SENTENCE}>
        {t("expiry.sentence", { expired: report.expired.length, expiredValue: text.money(report.expiredCents), soon: report.soon.length, soonValue: text.money(report.soonCents), days: report.days })}
      </p>

      {report.expired.length + report.soon.length > 0 && (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Figure label={t("expiry.expiredValue")} value={text.money(report.expiredCents)} note={t("expiry.batches", { count: report.expired.length })} />
            <Figure label={t("expiry.soonValue", { days: report.days })} value={text.money(report.soonCents)} note={t("expiry.batches", { count: report.soon.length })} />
          </div>
          {report.expired.length > 0 && section(t("expiry.expiredTitle"), report.expired, report.expiredCents)}
          {report.soon.length > 0 && section(t("expiry.soonTitle", { days: report.days }), report.soon, report.soonCents)}
          <p className={NOTE}>{t("expiry.note")}</p>
        </>
      )}
    </div>
  );
}

// -------------------------------------------------------------------------- 7. losses report

const personKey = (person: StockPerson) => person ?? "unknown";

async function LossesBody({ locale, text, report }: BodyProps<StockLossesReport>) {
  const [t, tStock] = await Promise.all([
    getTranslations({ locale, namespace: "reports.stock" }),
    getTranslations({ locale, namespace: "stock" }),
  ]);
  return (
    <div className="space-y-5">
      <p className={SENTENCE}>{t("losses.sentence", { count: report.lines.length, total: text.money(report.totalLossCents) })}</p>

      {report.lines.length > 0 && (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Figure label={t("losses.total")} value={text.money(report.totalLossCents)} strong />
            <Figure label={t("losses.lines")} value={String(report.lines.length)} />
          </div>

          <ReportSection title={t("losses.byReason")}>
            <ReportTable caption={t("losses.byReason")}>
              <thead>
                <tr>
                  <th scope="col" className={HEAD_CELL}>{t("cols.reason")}</th>
                  <th scope="col" className={NUM_HEAD_CELL}>{t("cols.lines")}</th>
                  <th scope="col" className={NUM_HEAD_CELL}>{t("cols.lost")}</th>
                </tr>
              </thead>
              <tbody>
                {report.byReason.map((reason) => (
                  <tr key={reason.reason} className="break-inside-avoid">
                    <td className={cn(CELL, "font-medium")}>{tStock(`reason.${reason.reason}`)}</td>
                    <td className={NUM_CELL}>{reason.lines}</td>
                    <td className={NUM_CELL}>{text.amount(reason.lossCents)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row" colSpan={2} className={cn(TOTAL_CELL, "text-start")}>{t("cols.total")}</th>
                  <td className={TOTAL_NUM_CELL}>{text.amount(report.totalLossCents)}</td>
                </tr>
              </tfoot>
            </ReportTable>
          </ReportSection>

          <ReportSection title={t("losses.title")}>
            <ReportTable caption={t("losses.title")}>
              <thead>
                <tr>
                  <th scope="col" className={HEAD_CELL}>{t("cols.date")}</th>
                  <th scope="col" className={HEAD_CELL}>{t("cols.product")}</th>
                  <th scope="col" className={NUM_HEAD_CELL}>{t("cols.quantity")}</th>
                  <th scope="col" className={NUM_HEAD_CELL}>{t("cols.value")}</th>
                </tr>
              </thead>
              <tbody>
                {report.lines.map((line) => (
                  <tr key={line.id} className="break-inside-avoid">
                    <td className={cn(CELL, "whitespace-nowrap")}>{text.shortDay(line.date)}</td>
                    <td className={CELL}>
                      <span className="font-medium break-words">{line.productName}</span>
                      <Sub>
                        {tStock(`reason.${line.reason}`)} · {t("losses.by", { person: t(`person.${personKey(line.by)}`) })}
                      </Sub>
                      {line.note && <Sub>{line.note}</Sub>}
                    </td>
                    <td className={NUM_CELL}>{text.stockChange(line)}</td>
                    <td className={cn(NUM_CELL, amountClass(line.valueCents))}>{text.amount(line.valueCents)}</td>
                  </tr>
                ))}
              </tbody>
            </ReportTable>
          </ReportSection>
          {report.truncated && <p className={NOTE}>{t("movement.truncated", { count: report.lines.length })}</p>}
          <p className={NOTE}>{t("losses.note")}</p>
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------- 8. stock count report

async function CountBody({ locale, text, report }: BodyProps<StockCountReport>) {
  const t = await getTranslations({ locale, namespace: "reports.stock" });
  return (
    <div className="space-y-5">
      <p className={SENTENCE}>{t("count.sentence", { count: report.lines.length, date: text.day(report.date), value: text.money(report.differenceCents) })}</p>

      {report.lines.length > 0 && (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Figure label={t("count.difference")} value={text.money(report.differenceCents)} cents={report.differenceCents} strong />
            <Figure label={t("count.batches")} value={String(report.lines.length)} />
          </div>

          <ReportSection title={t("count.title")}>
            <ReportTable caption={t("count.title")}>
              <thead>
                <tr>
                  <th scope="col" className={HEAD_CELL}>{t("cols.batch")}</th>
                  <th scope="col" className={NUM_HEAD_CELL}>{t("cols.system")}</th>
                  <th scope="col" className={NUM_HEAD_CELL}>{t("cols.counted")}</th>
                  <th scope="col" className={NUM_HEAD_CELL}>{t("cols.difference")}</th>
                  <th scope="col" className={NUM_HEAD_CELL}>{t("cols.value")}</th>
                </tr>
              </thead>
              <tbody>
                {report.lines.map((line) => {
                  const units = { unit: line.unit, looseUnit: line.looseUnit };
                  return (
                    <tr key={line.id} className="break-inside-avoid">
                      <td className={CELL}>
                        <span className="font-medium break-words">{line.productName}</span>
                        <Sub>{t("batchProfit.received", { date: text.shortDay(line.receivedOn) })}</Sub>
                        <Sub>{t("count.by", { person: t(`person.${personKey(line.by)}`) })}</Sub>
                      </td>
                      <td className={NUM_CELL}>{text.stock({ ...line.system, ...units })}</td>
                      <td className={NUM_CELL}>{text.stock({ ...line.counted, ...units })}</td>
                      <td className={NUM_CELL}>{text.stockChange({ ...line.difference, ...units })}</td>
                      <td className={cn(NUM_CELL, amountClass(line.valueCents))}>{text.amount(line.valueCents)}</td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row" colSpan={4} className={cn(TOTAL_CELL, "text-start")}>{t("cols.total")}</th>
                  <td className={cn(TOTAL_NUM_CELL, amountClass(report.differenceCents))}>{text.amount(report.differenceCents)}</td>
                </tr>
              </tfoot>
            </ReportTable>
          </ReportSection>
          <p className={NOTE}>{t("count.note")}</p>
        </>
      )}
    </div>
  );
}
