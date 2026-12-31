export interface Problem {
  /** What exactly was wrong, in English, for developers and logs. */
  error: string;
  /** The text the dashboard shows instead, in the language chosen there. */
  errorKey: string;
  /** Values for that text, such as `max`. */
  errorParams?: Record<string, string | number>;
}

/**
 * The body of every error reply. The server does not translate: only the
 * browser knows which language was chosen in the dashboard.
 */
export function problem(errorKey: string, error: string, errorParams?: Problem["errorParams"]): Problem {
  return { error, errorKey, ...(errorParams && { errorParams }) };
}

/** Something the dashboard would not send, or no longer, such as after an update. */
export const invalidRequest = (error: string) => problem("errors:validation.invalidRequest", error);

/** What was asked for is not there, usually because someone else deleted it. */
export const gone = (error: string) => problem("errors:bot.notFound", error);
