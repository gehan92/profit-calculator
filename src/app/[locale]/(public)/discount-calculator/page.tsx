import { getTranslations } from "next-intl/server";
import {
  CalculatorGuide,
  CalculatorPage,
  calculatorMetadata,
  requireCalculatorOn,
} from "@/components/calculators/calculator-page";
import { DiscountCalculator } from "@/components/calculators/discount-calculator";

export const generateMetadata = calculatorMetadata("discount");

/** /[locale]/discount-calculator: behind an admin switch, so it answers 404 while the switch is not On (D1.1). */
export default async function DiscountCalculatorPage() {
  await requireCalculatorOn("discount");
  const t = await getTranslations("calc.discount");

  return (
    <CalculatorPage
      id="discount"
      guide={
        <CalculatorGuide
          title={t("guideTitle")}
          formula={t("guideFormula")}
          example={t("guideExample")}
        />
      }
    >
      <DiscountCalculator />
    </CalculatorPage>
  );
}
