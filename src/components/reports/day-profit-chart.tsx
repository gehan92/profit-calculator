import type { PeriodPoint } from "@/lib/reports/report-model";

interface DayProfitChartProps {
  days: readonly PeriodPoint[];
  /** What a screen reader hears. */
  description: string;
  /** The label of a bar's value ("20,000"): only the best and the weakest day carry one. */
  amount: (cents: number) => string;
  /** The text of a bar's hover title: "Sat, Nov 14: 8,500". */
  title: (point: PeriodPoint) => string;
}

const WIDTH = 640;
const HEIGHT = 230;
const TOP = 26;
const BOTTOM = 34;

/**
 * The profit of each day as bars: green above the line for a profit, red and
 * hatched below it for a loss (so it still reads in black and white). Days
 * with no records get no bar, only their number under the line. The best and
 * the weakest day carry their amount. Drawn on the server as plain SVG, so the
 * same picture is on the screen, in print and in the PDF.
 */
export function DayProfitChart({ days, description, amount, title }: DayProfitChartProps) {
  if (days.length === 0) return null;

  const values = days.map((day) => day.profitCents);
  const high = Math.max(0, ...values);
  const low = Math.min(0, ...values);
  const span = high - low || 1;
  const plotHeight = HEIGHT - TOP - BOTTOM;
  const zeroY = TOP + (high / span) * plotHeight;
  const slot = WIDTH / days.length;
  const barWidth = Math.max(2, Math.min(24, slot * 0.7));

  const recorded = days.filter((day) => day.entriesOnDays > 0);
  const best = recorded.length > 0 ? recorded.reduce((a, b) => (b.profitCents > a.profitCents ? b : a)) : null;
  const weakest = recorded.length > 1 ? recorded.reduce((a, b) => (b.profitCents < a.profitCents ? b : a)) : null;
  const labelEvery = days.length > 16 ? 5 : 1;

  return (
    <svg
      role="img"
      aria-label={description}
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      className="h-auto w-full text-neutral-700"
    >
      <defs>
        <pattern id="loss-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="6" height="6" fill="#fecaca" />
          <line x1="0" y1="0" x2="0" y2="6" stroke="#dc2626" strokeWidth="3" />
        </pattern>
      </defs>

      <line x1="0" x2={WIDTH} y1={zeroY} y2={zeroY} stroke="currentColor" strokeWidth="1" />

      {days.map((day, index) => {
        const x = index * slot + (slot - barWidth) / 2;
        const isLossDay = day.profitCents < 0;
        const barHeight = (Math.abs(day.profitCents) / span) * plotHeight;
        const y = isLossDay ? zeroY : zeroY - barHeight;
        const dayNumber = Number(day.date.slice(8));
        const showLabel = (dayNumber - 1) % labelEvery === 0 || index === days.length - 1;
        const flagged = day === best || day === weakest;

        return (
          <g key={day.date}>
            {day.entriesOnDays > 0 && day.profitCents !== 0 && (
              <rect
                x={x}
                y={y}
                width={barWidth}
                height={Math.max(1, barHeight)}
                fill={isLossDay ? "url(#loss-hatch)" : "#16a34a"}
                stroke={isLossDay ? "#dc2626" : "#15803d"}
                strokeWidth="0.75"
              >
                <title>{title(day)}</title>
              </rect>
            )}
            {flagged && (
              <text
                x={x + barWidth / 2}
                y={isLossDay ? y + barHeight + 11 : y - 4}
                textAnchor="middle"
                fontSize="10"
                fontWeight="600"
                fill={isLossDay ? "#b91c1c" : "#15803d"}
                className="money"
              >
                {amount(day.profitCents)}
              </text>
            )}
            {showLabel && (
              <text x={x + barWidth / 2} y={HEIGHT - 8} textAnchor="middle" fontSize="10" fill="currentColor">
                {dayNumber}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}
