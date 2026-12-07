import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { BreakEvenCalculator } from "@/components/calculators/break-even-calculator";
import { CalculatorIcon } from "@/components/calculators/calculator-icon";
import { DashboardCalculatorLinks } from "@/components/calculators/calculator-links";
import { CalculatorGuide } from "@/components/calculators/calculator-page";
import { DiscountCalculator } from "@/components/calculators/discount-calculator";
import { MarginCalculator } from "@/components/calculators/margin-calculator";
import { MarginVatCalculator } from "@/components/calculators/margin-vat-calculator";
import { ProfitCalculator } from "@/components/calculators/profit-calculator";
import { SellingPriceCalculator } from "@/components/calculators/selling-price-calculator";
import { CurrencyProvider } from "@/components/currency-context";
import { PageHeader } from "@/components/ui/page-header";
import { dashboardCalculatorHref, filterCalculators, type CalculatorId } from "@/config/calculators";
import type { AppLocale } from "@/i18n/config";
import { Link } from "@/i18n/navigation";
import { requireDashboardPage } from "@/lib/auth/dashboard-access";
import { getCalculatorTemplates } from "@/lib/calculators/templates";
import { getFeatures } from "@/lib/features";
import { can, dashboardRoutes } from "@/lib/roles";
import { cn } from "@/lib/utils";

/**
 * Every calculator in one dashboard screen: all the tools across the top, the
 * chosen one open under them, and how it is worked out beside it. The same
 * calculators as the public pages, in the shop's own currency, with the
 * switches (D7) read for this person.
 */
export async function CalculatorWorkspace({ locale, selected }: { locale: AppLocale; selected: CalculatorId }) {
  const { membership } = await requireDashboardPage(locale, dashboardRoutes.calculators);
  const [features, t, tCalc, tGuide] = await Promise.all([
    getFeatures(locale),
    getTranslations({ locale, namespace: "dashboard" }),
    getTranslations({ locale, namespace: "calc" }),
    getTranslations({ locale, namespace: `calc.${selected}` }),
  ]);
  const calculators = filterCalculators(features);
  // A tool whose switch is not on for this person does not exist.
  if (!calculators.some((calculator) => calculator.id === selected)) notFound();

  return (
    <div className="space-y-6">
      <PageHeader title={t("calculatorsTitle")} description={t("calculatorsBody")} />

      <nav aria-label={t("calculatorsTitle")}>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-[repeat(auto-fit,minmax(11rem,1fr))]">
          {calculators.map((calculator) => {
            const active = calculator.id === selected;
            return (
              <li key={calculator.id}>
                <Link
                  href={dashboardCalculatorHref(calculator)}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex h-full min-h-16 flex-col items-start gap-2 rounded-2xl border p-3 transition-colors sm:flex-row sm:items-center sm:gap-3 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                    active ? "border-primary bg-primary-soft" : "bg-card hover:border-primary/40",
                  )}
                >
                  <span
                    className={cn(
                      "flex size-10 shrink-0 items-center justify-center rounded-xl",
                      active ? "bg-primary text-primary-foreground" : "bg-primary-soft text-primary",
                    )}
                  >
                    <CalculatorIcon id={calculator.id} className="size-5" />
                  </span>
                  <span className="min-w-0 text-sm leading-tight font-semibold wrap-anywhere">{tCalc(`${calculator.id}.name`)}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <section aria-labelledby="calculator-title" className="space-y-4">
        <div>
          <h2 id="calculator-title" className="text-xl font-semibold tracking-tight">
            {tGuide("title")}
          </h2>
          <p className="text-sm text-pretty text-muted-foreground">{tGuide("intro")}</p>
        </div>

        <div className="grid gap-6 2xl:grid-cols-[minmax(0,1fr)_22rem] 2xl:items-start">
          <div className="min-w-0">
            <CurrencyProvider currency={membership.business.currency}>
              <DashboardCalculatorLinks canAdd={can(membership.role, "addEntry")}>
                {await calculatorFor(selected, features)}
              </DashboardCalculatorLinks>
            </CurrencyProvider>
          </div>
          <CalculatorGuide sideColumn title={tGuide("guideTitle")} formula={tGuide("guideFormula")} example={tGuide("guideExample")} />
        </div>
      </section>
    </div>
  );
}

async function calculatorFor(id: CalculatorId, features: ReadonlySet<string>): Promise<ReactNode> {
  switch (id) {
    case "profit":
      // The templates are only read while their switch is on (D1.1).
      return <ProfitCalculator templates={features.has("business_templates") ? await getCalculatorTemplates() : []} />;
    case "margin":
      return <MarginCalculator showSlider={features.has("price_slider")} showDiscountLink={features.has("discount_check")} />;
    case "price":
      return <SellingPriceCalculator showSlider={features.has("price_slider")} />;
    case "breakEven":
      return <BreakEvenCalculator />;
    case "discount":
      return <DiscountCalculator />;
    case "marginVat":
      return <MarginVatCalculator />;
  }
}
