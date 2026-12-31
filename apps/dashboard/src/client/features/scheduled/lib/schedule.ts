/** Common schedules, named by their key under "scheduled:cronPresets". */
export const CRON_PRESETS: Record<string, string> = {
  everyHour: "0 * * * *",
  every6Hours: "0 */6 * * *",
  daily9am: "0 9 * * *",
  dailyMidnight: "0 0 * * *",
  weeklyMonday: "0 9 * * 1",
  monthly1st: "0 9 1 * *",
};

/** The key of the preset a cron expression stands for, if any. */
export function presetFor(cronExpr: string): string | undefined {
  return Object.keys(CRON_PRESETS).find((key) => CRON_PRESETS[key] === cronExpr);
}
