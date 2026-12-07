"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import { dashboardCalculatorHref, getCalculator, type CalculatorId } from "@/config/calculators";
import { publicRoutes } from "@/config/site";
import { dashboardRoutes } from "@/lib/roles";

interface CalculatorLinks {
  /** Another calculator. */
  tool: (id: CalculatorId) => string;
  /** "Save to my records". `null` when this person may not add records. */
  save: string | null;
}

const PUBLIC_LINKS: CalculatorLinks = {
  tool: (id) => getCalculator(id).href,
  save: publicRoutes.tryMyBusiness,
};

const CalculatorLinksContext = createContext<CalculatorLinks>(PUBLIC_LINKS);

/**
 * Inside the dashboard every link a calculator offers stays in the dashboard.
 * On the public pages there is no provider, so they keep their own addresses.
 */
export function DashboardCalculatorLinks({ canAdd, children }: { canAdd: boolean; children: ReactNode }) {
  const links = useMemo<CalculatorLinks>(
    () => ({
      tool: (id) => dashboardCalculatorHref(getCalculator(id)),
      save: canAdd ? dashboardRoutes.add : null,
    }),
    [canAdd],
  );
  return <CalculatorLinksContext.Provider value={links}>{children}</CalculatorLinksContext.Provider>;
}

export function useCalculatorLinks(): CalculatorLinks {
  return useContext(CalculatorLinksContext);
}
