import i18next from "i18next";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    /** Which problem it is; the message is its text in the user's language. */
    public errorKey?: string,
    /** Seconds to wait before retrying, from the Retry-After header. */
    public retryAfter?: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

function readCookie(name: string): string | undefined {
  const match = document.cookie.match(
    new RegExp(`(?:^|;\\s*)${name}=([^;]*)`),
  );
  return match ? decodeURIComponent(match[1]) : undefined;
}

let csrfInFlight: Promise<string | undefined> | null = null;

/**
 * Obtain a CSRF token for the double-submit check the server enforces on
 * mutating /api requests. Reads the JS-readable `csrf_token` cookie the
 * server sets; if absent, requests one from `/auth/csrf` (which sets the
 * cookie and returns the token). Concurrent callers share one in-flight
 * request so we never race multiple token issuances.
 */
export async function getCsrfToken(): Promise<string | undefined> {
  const existing = readCookie("csrf_token");
  if (existing) return existing;
  if (!csrfInFlight) {
    csrfInFlight = fetch("/auth/csrf", { method: "GET" })
      .then(async (res) => {
        if (!res.ok) return undefined;
        const data = (await res.json().catch(() => null)) as
          | { token?: string }
          | null;
        return data?.token ?? readCookie("csrf_token");
      })
      .catch(() => undefined)
      .finally(() => {
        csrfInFlight = null;
      });
  }
  return csrfInFlight;
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const headers: Record<string, string> = { ...options.headers as Record<string, string> };
  if (options.body) {
    headers["Content-Type"] ??= "application/json";
  }

  // Attach the CSRF double-submit token on mutating requests so the server's
  // requireCsrf preHandler accepts them (cookie value must equal this header).
  const method = (options.method ?? "GET").toUpperCase();
  if (!SAFE_METHODS.has(method)) {
    const csrf = await getCsrfToken();
    if (csrf) headers["x-csrf-token"] ??= csrf;
  }

  const res = await fetch(path, {
    ...options,
    headers,
  });

  if (res.status === 401) {
    window.location.href = "/auth/login";
    throw new ApiError(401, "Not authenticated");
  }

  if (!res.ok) throw await toApiError(res);
  return (await res.json()) as T;
}

/** What went wrong, in the language chosen in the dashboard. */
export async function toApiError(res: Response): Promise<ApiError> {
  // A proxy in front of the dashboard answers in HTML, not JSON.
  const body: { error?: string; errorKey?: string; errorParams?: Record<string, string | number> } = await res
    .json()
    .catch(() => ({}));
  const key = body.errorKey ?? (body.error ? undefined : "errors:server.internal");
  const message = key && i18next.exists(key) ? i18next.t(key, body.errorParams) : body.error;
  const retryAfter = Number(res.headers.get("retry-after"));
  return new ApiError(
    res.status,
    message ?? "Request failed",
    body.errorKey,
    Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : undefined,
  );
}
