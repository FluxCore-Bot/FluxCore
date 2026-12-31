import type { ModCase } from "../../../shared/lib/schemas";

export type CaseStatus = "running" | "ended" | "overdue" | "unbanFailed";

/**
 * Whether a time-limited punishment is still in force, or null for actions
 * that have no end. A timeout ends by itself; a tempban lasts until the bot
 * lifts it, which is why passing its expiry is not enough to call it ended.
 */
export function caseStatus(modCase: ModCase, now: number): CaseStatus | null {
  if (modCase.action !== "tempban" && modCase.action !== "timeout") return null;
  if (!modCase.expiresAt) return null;
  const expired = new Date(modCase.expiresAt).getTime() <= now;

  if (modCase.action === "timeout") return expired ? "ended" : "running";
  if (modCase.unbanFailedAt) return "unbanFailed";
  if (!modCase.active) return "ended";
  return expired ? "overdue" : "running";
}

const UNITS = [
  ["day", 86_400],
  ["hour", 3_600],
  ["minute", 60],
  ["second", 1],
] as const;

/** "7 days", in the given language. Uses the largest unit that fits exactly. */
export function formatDuration(seconds: number, language: string): string {
  const [unit, size] = UNITS.find(([, s]) => seconds >= s && seconds % s === 0) ?? UNITS[3];
  return new Intl.NumberFormat(language, { style: "unit", unit, unitDisplay: "long" }).format(
    seconds / size,
  );
}

/** "in 3 days", in the given language. */
export function formatTimeUntil(iso: string, now: number, language: string): string {
  const seconds = Math.max(1, Math.round((new Date(iso).getTime() - now) / 1000));
  const [unit, size] = UNITS.find(([, s]) => seconds >= s) ?? UNITS[3];
  return new Intl.RelativeTimeFormat(language).format(Math.round(seconds / size), unit);
}
