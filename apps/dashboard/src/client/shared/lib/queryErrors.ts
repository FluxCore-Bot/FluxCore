import type { Query } from "@tanstack/react-query";
import { ApiError } from "./client";

/**
 * Who shows a query's failure when there is nothing loaded yet:
 * - "page" (default): the page is replaced by an error with a Retry button.
 * - "section": the same, except a missing permission, which the section that
 *   needs the data explains in place, so the rest of the page stays usable.
 * - "self": the component using the query shows it.
 */
export type QueryErrorDisplay = "page" | "section" | "self";

declare module "@tanstack/react-query" {
  interface Register {
    queryMeta: { errors?: QueryErrorDisplay };
  }
}

export function isForbidden(error: unknown): boolean {
  return error instanceof ApiError && error.status === 403;
}

/** A refusal or a missing record will not change on a second try. */
export function shouldRetryQuery(failureCount: number, error: Error): boolean {
  if (error instanceof ApiError && [401, 403, 404].includes(error.status)) return false;
  return failureCount < 1;
}

type FailedQuery = { state: Pick<Query["state"], "data">; meta?: { errors?: QueryErrorDisplay } };

/**
 * The rule every page follows: a failed first load must never render as an
 * empty list, a zero or a form full of defaults. A failed background refresh
 * keeps what is already on screen.
 */
export function shouldShowPageError(error: unknown, query: FailedQuery): boolean {
  if (query.state.data !== undefined) return false;
  switch (query.meta?.errors) {
    case "self":
      return false;
    case "section":
      return !isForbidden(error);
    default:
      return true;
  }
}
