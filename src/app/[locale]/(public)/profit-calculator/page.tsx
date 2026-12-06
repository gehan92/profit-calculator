import { getTranslations } from "next-intl/server";
import {
  CalculatorGuide,
  CalculatorPage,
  calculatorMetadata,
  isToolOn,
} from "@/components/calculators/calculator-page";
import { ProfitCalculator } from "@/components/calculators/profit-calculator";
import { getCalculatorTemplates } from "@/lib/calculators/templates";

export const generateMetadata = calculatorMetadata("profit");

/** /[locale]/profit-calculator (Part D1, Part F2). */
export default async function ProfitCalculatorPage() {
  const [t, templatesOn] = await Promise.all([getTranslations("calc.profit"), isToolOn("business_templates")]);
  // The templates are only read while their switch is On (D1.1).
  const templates = templatesOn ? await getCalculatorTemplates() : [];

  return (
    <CalculatorPage
      id="profit"
      guide={
        <CalculatorGuide
          title={t("guideTitle")}
          formula={t("guideFormula")}
          example={t("guideExample")}
        />
      }
    >
      <ProfitCalculator templates={templates} />
    </CalculatorPage>
  );
}
