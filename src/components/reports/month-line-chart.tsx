import type { MonthRow } from "@/lib/reports/pro-report-model";

interface MonthLineChartProps {
  rows: readonly MonthRow[];
  /** What a screen reader hears. */
  description: string;
  /** "20,000" for a point's label. */
  amount: (cents: number) => string;
  /** "Oct": the name under a month. */
  monthName: (month: string) => string;
}

const WIDTH = 640;
const HEIGHT = 250;
const LEFT = 8;
const RIGHT = 8;
const TOP = 30;
const BOTTOM = 30;

/**
 * Monthly income and profit as two lines with a labelled value at every month
 * (spec D10: "readable in black and white"): income is a solid line with round
 * markers, profit a dashed line with square markers, so they differ without
 * colour. Months with no records are left out of the lines and marked on the
 * axis instead of being drawn as a drop to 0. Plain SVG drawn on the server.
 */
export function MonthLineChart({ rows, description, amount, monthName }: MonthLineChartProps) {
  if (rows.length === 0) return null;

  const values = rows.filter((row) => row.recorded).flatMap((row) => [row.incomeCents, row.profitCents]);
  const high = Math.max(0, ...values);
  const low = Math.min(0, ...values);
  const span = high - low || 1;
  const plotWidth = WIDTH - LEFT - RIGHT;
  const plotHeight = HEIGHT - TOP - BOTTOM;
  const x = (index: number) => LEFT + (rows.length === 1 ? plotWidth / 2 : (index / (rows.length - 1)) * plotWidth);
  const y = (cents: number) => TOP + ((high - cents) / span) * plotHeight;
  const zeroY = y(0);

  /** One segment of the line for each run of months with records. */
  const runs: MonthRow[][] = [];
  for (const row of rows) {
    if (!row.recorded) runs.push([]);
    else if (runs.length === 0 || runs.at(-1)?.length === 0) runs.push([row]);
    else runs.at(-1)?.push(row);
  }
  const points = (pick: (row: MonthRow) => number) =>
    runs.filter((run) => run.length > 0).map((run) => run.map((row) => `${x(rows.indexOf(row)).toFixed(1)},${y(pick(row)).toFixed(1)}`).join(" "));

  return (
    <svg role="img" aria-label={description} viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="h-auto w-full text-neutral-700">
      <line x1={LEFT} x2={WIDTH - RIGHT} y1={zeroY} y2={zeroY} stroke="currentColor" strokeWidth="1" />

      {points((row) => row.incomeCents).map((line) => (
        <polyline key={`i-${line}`} points={line} fill="none" stroke="#171717" strokeWidth="2" />
      ))}
      {points((row) => row.profitCents).map((line) => (
        <polyline key={`p-${line}`} points={line} fill="none" stroke="#171717" strokeWidth="2" strokeDasharray="6 4" />
      ))}

      {rows.map((row, index) => {
        const cx = x(index);
        return (
          <g key={row.month}>
            {row.recorded && (
              <>
                <circle cx={cx} cy={y(row.incomeCents)} r="4" fill="#171717" />
                <text x={cx} y={y(row.incomeCents) - 8} textAnchor="middle" fontSize="9.5" fontWeight="600" fill="#171717" className="money">
                  {amount(row.incomeCents)}
                </text>
                <rect x={cx - 3.5} y={y(row.profitCents) - 3.5} width="7" height="7" fill="#fff" stroke="#171717" strokeWidth="1.8" />
                <text
                  x={cx}
                  y={y(row.profitCents) + 17}
                  textAnchor="middle"
                  fontSize="9.5"
                  fontWeight="600"
                  fill={row.profitCents < 0 ? "#b91c1c" : "#404040"}
                  className="money"
                >
                  {amount(row.profitCents)}
                </text>
              </>
            )}
            <text x={cx} y={HEIGHT - 10} textAnchor="middle" fontSize="10" fill="currentColor">
              {monthName(row.month)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
