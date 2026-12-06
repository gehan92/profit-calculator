import "server-only";
import { getPublicFeatureKeys } from "@/lib/features/public-features";
import { filterCalculators, type CalculatorDefinition } from "./calculators";

/** The calculators a visitor can see in this language: the always-on four plus every tool whose switch is On. */
export async function getVisibleCalculators(locale: string): Promise<CalculatorDefinition[]> {
  return filterCalculators(await getPublicFeatureKeys(locale));
}
