import { ArrowRightIcon } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import type { CalculatorId } from "@/config/calculators";
import { getVisibleCalculators } from "@/config/calculators.server";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { CalculatorIcon } from "./calculator-icon";

/**
 * Columns on a laptop and wider, by how many tools are shown, so the last row is never
 * left half empty: 6 tools = 3 + 3 on a laptop and one row of 6 on a big screen.
 * (Full class names on purpose: Tailwind only builds classes it can read in the file.)
 */
const WIDE_COLUMNS: Record<number, string> = {
  2: "lg:grid-cols-2",
  3: "lg:grid-cols-3",
  4: "lg:grid-cols-4",
  5: "lg:grid-cols-3 xl:grid-cols-5",
  6: "lg:grid-cols-3 2xl:grid-cols-6",
};

interface CalculatorGridProps {
  /** Leave out the calculator the user is already on ("links to the other tools", Part F4.5). */
  exclude?: CalculatorId;
}

export async function CalculatorGrid({ exclude }: CalculatorGridProps) {
  const [t, locale] = await Promise.all([getTranslations("calc"), getLocale()]);
  const calculators = (await getVisibleCalculators(locale)).filter((calculator) => calculator.id !== exclude);

  return (
    <ul
      className={cn(
        "grid gap-3 sm:grid-cols-2",
        WIDE_COLUMNS[calculators.length] ?? "lg:grid-cols-4",
      )}
    >
      {calculators.map((calculator) => (
        <li key={calculator.id}>
          <Link
            href={calculator.href}
            className="group flex h-full flex-col gap-4 rounded-xl border bg-card p-5 transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-pop hover:shadow-primary/5 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            <span className="flex size-11 items-center justify-center rounded-xl bg-primary-soft text-primary">
              <CalculatorIcon id={calculator.id} className="size-5" />
            </span>
            <span className="space-y-1">
              <span className="block text-lg font-semibold">{t(`${calculator.id}.name`)}</span>
              <span className="block text-sm text-muted-foreground">
                {t(`${calculator.id}.description`)}
              </span>
            </span>
            <ArrowRightIcon
              aria-hidden="true"
              className="mt-auto size-5 text-primary transition-transform group-hover:translate-x-1"
            />
          </Link>
        </li>
      ))}
    </ul>
  );
}
