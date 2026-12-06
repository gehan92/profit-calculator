import { getTranslations } from "next-intl/server";
import {
  CalculatorGuide,
  CalculatorPage,
  calculatorMetadata,
  isToolOn,
} from "@/components/calculators/calculator-page";
import { MarginCalculator } from "@/components/calculators/margin-calculator";

export const generateMetadata = calculatorMetadata("margin");

/** /[locale]/margin-calculator (Part D1, Part F2). */
export default async function MarginCalculatorPage() {
  const [t, showSlider, showDiscountLink] = await Promise.all([
    getTranslations("calc.margin"),
    isToolOn("price_slider"),
    isToolOn("discount_check"),
  ]);

  return (
    <CalculatorPage
      id="margin"
      guide={
        <CalculatorGuide
          title={t("guideTitle")}
          formula={t("guideFormula")}
          example={t("guideExample")}
        />
      }
    >
      <MarginCalculator showSlider={showSlider} showDiscountLink={showDiscountLink} />
    </CalculatorPage>
  );
}
