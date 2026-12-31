import i18next from "i18next";

/*
 * Dates and numbers follow the language chosen in the dashboard. Without a
 * language the browser uses the operating system's, so two people looking at
 * the same page would read different dates.
 */

export function formatNumber(value: number): string {
  return value.toLocaleString(i18next.language);
}

export function formatDate(value: string | number | Date): string {
  return new Date(value).toLocaleDateString(i18next.language, { dateStyle: "medium" });
}

export function formatTime(value: string | number | Date): string {
  return new Date(value).toLocaleTimeString(i18next.language, { timeStyle: "short" });
}

export function formatDateTime(value: string | number | Date): string {
  return new Date(value).toLocaleString(i18next.language, { dateStyle: "medium", timeStyle: "short" });
}

const UNITS = [
  ["day", 86_400],
  ["hour", 3_600],
  ["minute", 60],
] as const;

/** "3 hours ago". */
export function formatTimeAgo(value: string | number | Date, now = Date.now()): string {
  const seconds = Math.max(0, Math.round((now - new Date(value).getTime()) / 1000));
  const [unit, size] = UNITS.find(([, s]) => seconds >= s) ?? ["second", Infinity];
  return new Intl.RelativeTimeFormat(i18next.language, { numeric: "auto" }).format(
    -Math.floor(seconds / size),
    unit,
  );
}

/** "today". */
export function formatToday(): string {
  return new Intl.RelativeTimeFormat(i18next.language, { numeric: "auto" }).format(0, "day");
}

/** "7 days". */
export function formatDays(days: number): string {
  return new Intl.NumberFormat(i18next.language, { style: "unit", unit: "day", unitDisplay: "long" }).format(days);
}

/** "Dec 31", for a day written as "2026-12-31". The same day in every timezone. */
export function formatDay(day: string): string {
  return new Date(day).toLocaleDateString(i18next.language, { month: "short", day: "numeric", timeZone: "UTC" });
}
