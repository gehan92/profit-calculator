"use client";

import { Button } from "@/components/ui/button";
import { useCalcFormat } from "./use-calc-format";

interface PercentChipsProps {
  /** Words before the chips, for screen readers (e.g. "Quick choices"). */
  label: string;
  values: readonly number[];
  /** The percent now in the field, so the matching chip looks pressed. */
  current: number | null;
  onPick: (pct: number) => void;
}

/** Quick percent choices under a field (Part E6): one tap instead of typing. */
export function PercentChips({ label, values, current, onPick }: PercentChipsProps) {
  const { percent } = useCalcFormat();

  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {values.map((value) => (
        <Button
          key={value}
          type="button"
          variant={current === value ? "default" : "outline"}
          aria-pressed={current === value}
          className="h-11 rounded-full px-4"
          onClick={() => onPick(value)}
        >
          {percent(value)}
        </Button>
      ))}
    </div>
  );
}
