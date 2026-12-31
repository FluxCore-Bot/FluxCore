import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useTranslation } from "react-i18next";
import { formatDay, formatNumber } from "../../../shared/lib/format";
import { everyDay, type TrendDay } from "../lib/trend";

/** Told apart by people with any kind of color vision, on this background. */
const SERIES = [
  { key: "success", label: "executionChart.success", color: "#7c80f5" },
  { key: "error", label: "executionChart.errors", color: "#e8566e" },
] as const;

const TICK = { fill: "var(--color-text-muted)", fontSize: 12 };

interface DayTooltipProps {
  active?: boolean;
  payload?: { payload: TrendDay }[];
}

function DayTooltip({ active, payload }: DayTooltipProps) {
  const { t } = useTranslation("overview");
  const day = payload?.[0]?.payload;
  if (!active || !day) return null;
  return (
    <div className="rounded-md bg-surface-high px-3 py-2 text-sm shadow-lg glass-edge">
      <p className="font-medium">{formatDay(day.date)}</p>
      {SERIES.map(({ key, label, color }) => (
        <p key={key} className="flex items-center gap-2 text-text-muted">
          <span className="h-2 w-2 rounded-xs" style={{ backgroundColor: color }} />
          {t(label)}
          <span className="ms-auto ps-4 text-text tabular-nums">{formatNumber(day[key])}</span>
        </p>
      ))}
    </div>
  );
}

/** How often rules ran each day, and how many of those runs failed. */
export function ExecutionChart({ data, days }: { data: TrendDay[]; days: number }) {
  const { t } = useTranslation("overview");
  const trend = everyDay(data, days);

  return (
    <section aria-labelledby="trend-title" className="rounded-lg bg-surface-low p-5 glass-edge">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-1">
        <h3 id="trend-title" className="text-sm font-semibold">
          {t("executionChart.title")}
        </h3>
        <ul className="flex gap-4 text-sm text-text-muted">
          {SERIES.map(({ key, label, color }) => (
            <li key={key} className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-xs" style={{ backgroundColor: color }} />
              {t(label)}
            </li>
          ))}
        </ul>
      </div>
      {/* Left to right in every language, like the dates on its axis. */}
      <div className="h-56" dir="ltr" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={trend} accessibilityLayer={false} margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--color-border)" />
            <XAxis
              dataKey="date"
              tickFormatter={formatDay}
              tick={TICK}
              tickLine={false}
              axisLine={false}
              minTickGap={24}
            />
            <YAxis tick={TICK} tickLine={false} axisLine={false} allowDecimals={false} width={32} />
            <Tooltip content={<DayTooltip />} cursor={{ fill: "rgba(255,255,255,0.05)" }} />
            {SERIES.map(({ key, color }) => (
              <Bar
                key={key}
                dataKey={key}
                stackId="runs"
                fill={color}
                // The background between two parts of a bar, so they stay apart.
                stroke="var(--color-surface-low)"
                strokeWidth={1}
                maxBarSize={32}
                isAnimationActive={false}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
      <table className="sr-only" aria-labelledby="trend-title">
        <tbody>
          {trend.map((day) => (
            <tr key={day.date}>
              <th scope="row">{formatDay(day.date)}</th>
              {SERIES.map(({ key, label }) => (
                <td key={key}>{`${t(label)}: ${day[key]}`}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
