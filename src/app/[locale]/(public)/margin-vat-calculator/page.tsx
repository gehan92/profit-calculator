import { getTranslations } from "next-intl/server";
import {
  CalculatorGuide,
  CalculatorPage,
  calculatorMetadata,
  requireCalculatorOn,
} from "@/components/calculators/calculator-page";
import { MarginVatCalculator } from "@/components/calculators/margin-vat-calculator";

export const generateMetadata = calculatorMetadata("marginVat");

/** /[locale]/margin-vat-calculator: behind an admin switch, so it answers 404 while the switch is not On (D1.1). */
export default async function MarginVatCalculatorPage() {
  await requireCalculatorOn("marginVat");
  const t = await getTranslations("calc.marginVat");

  return (
    <CalculatorPage
      id="marginVat"
      guide={
        <CalculatorGuide
          title={t("guideTitle")}
          formula={t("guideFormula")}
          example={t("guideExample")}
        />
      }
    >
      <MarginVatCalculator />
    </CalculatorPage>
  );
}
