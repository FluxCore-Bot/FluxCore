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
