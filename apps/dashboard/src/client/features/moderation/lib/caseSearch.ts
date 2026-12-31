import type { ModCaseFilters } from "../hooks/useModeration";

// No "warn": warnings are kept separately and never become cases.
export const ACTION_KEYS = ["ban", "tempban", "kick", "timeout", "softban", "note"] as const;
export type ActionKey = (typeof ACTION_KEYS)[number];

/** The page's state, kept in the URL so it survives a reload and can be shared. */
export interface CaseSearch {
  user?: string;
  moderator?: string;
  action?: ActionKey;
  /** Days, as YYYY-MM-DD in the reader's own time zone. Both inclusive. */
  from?: string;
  to?: string;
  /** Absent for newest first. */
  order?: "asc";
  page?: number;
  tab?: "settings";
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;

const text = (value: unknown) => (typeof value === "string" && value !== "" ? value : undefined);
const day = (value: unknown) =>
  typeof value === "string" && DAY.test(value) && !Number.isNaN(Date.parse(value)) ? value : undefined;

/** Reads the query string, dropping anything malformed. */
export function parseCaseSearch(search: Record<string, unknown>): CaseSearch {
  const parsed: CaseSearch = {
    user: text(search.user),
    moderator: text(search.moderator),
    action: ACTION_KEYS.find((key) => key === search.action),
    from: day(search.from),
    to: day(search.to),
    order: search.order === "asc" ? "asc" : undefined,
    page:
      typeof search.page === "number" && Number.isInteger(search.page) && search.page > 1
        ? search.page
        : undefined,
    tab: search.tab === "settings" ? "settings" : undefined,
  };
  return parsed;
}

export function hasFilters({ user, moderator, action, from, to }: CaseSearch): boolean {
  return [user, moderator, action, from, to].some(Boolean);
}

/** Midnight at the start of a day, `offset` days later, in the reader's zone. */
function startOfDay(date: string, offset = 0): string {
  const [year, month, dayOfMonth] = date.split("-").map(Number);
  return new Date(year, month - 1, dayOfMonth + offset).toISOString();
}

export function toApiFilters(search: CaseSearch, limit: number): ModCaseFilters {
  return {
    userId: search.user,
    moderatorId: search.moderator,
    action: search.action,
    from: search.from && startOfDay(search.from),
    to: search.to && startOfDay(search.to, 1),
    order: search.order,
    page: search.page ?? 1,
    limit,
  };
}
