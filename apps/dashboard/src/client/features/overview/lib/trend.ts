export interface TrendDay {
  date: string;
  success: number;
  error: number;
}

const DAY = 86_400_000;

/** The server leaves out days without executions. A chart must not close the gap. */
export function everyDay(trend: TrendDay[], days: number, now = Date.now()): TrendDay[] {
  const found = new Map(trend.map((day) => [day.date.slice(0, 10), day]));
  const dayBefore = (n: number) => new Date(now - n * DAY).toISOString().slice(0, 10);
  // "7 days" starts at this time of day, so it can reach into an eighth day.
  const length = found.has(dayBefore(days)) ? days + 1 : days;
  return Array.from({ length }, (_, i) => {
    const date = dayBefore(length - 1 - i);
    return { date, success: found.get(date)?.success ?? 0, error: found.get(date)?.error ?? 0 };
  });
}
