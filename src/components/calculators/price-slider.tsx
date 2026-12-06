"use client";

import { SLIDER_MAX_PCT, SLIDER_MIN_PCT, SLIDER_STEP_PCT } from "@/lib/calc";
import { cn } from "@/lib/utils";
import { useCalcFormat } from "./use-calc-format";

interface PriceSliderProps {
  id: string;
  label: string;
  /** Whole percent, already inside 0–200. */
  value: number;
  onValueChange: (pct: number) => void;
  /** Greyed out until there is a cost to work from. */
  disabled?: boolean;
  /** Short help under the slider, e.g. "Type your cost first." */
  hint?: string;
}

/**
 * Price slider (D1.1): moves the markup from 0% to 200% in 1% steps, so the
 * price, profit and margin update while a finger or mouse moves.
 *
 * A real `<input type="range">`: arrow keys, Home/End, screen readers and touch
 * work without extra code. The percent is also shown in words for screen readers.
 */
export function PriceSlider({ id, label, value, onValueChange, disabled = false, hint }: PriceSliderProps) {
  const { percent } = useCalcFormat();
  const hintId = hint ? `${id}-hint` : undefined;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-3">
        <label htmlFor={id} className="text-base font-medium">
          {label}
        </label>
        <output
          htmlFor={id}
          className={cn("money text-lg font-bold text-primary", disabled && "text-muted-foreground")}
        >
          {percent(value)}
        </output>
      </div>

      <input
        id={id}
        type="range"
        min={SLIDER_MIN_PCT}
        max={SLIDER_MAX_PCT}
        step={SLIDER_STEP_PCT}
        value={value}
        disabled={disabled}
        aria-describedby={hintId}
        aria-valuetext={percent(value)}
        onChange={(event) => onValueChange(Number(event.target.value))}
        className="block h-11 w-full cursor-pointer accent-primary disabled:cursor-not-allowed disabled:opacity-50"
      />

      <div aria-hidden="true" className="money flex justify-between text-xs text-muted-foreground">
        <span>{percent(SLIDER_MIN_PCT)}</span>
        <span>{percent(SLIDER_MAX_PCT)}</span>
      </div>

      {hint && (
        <p id={hintId} className="text-sm text-muted-foreground">
          {hint}
        </p>
      )}
    </div>
  );
}
