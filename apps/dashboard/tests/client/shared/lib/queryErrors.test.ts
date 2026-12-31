import { describe, it, expect } from "vitest";
import { ApiError } from "../../../../src/client/shared/lib/client";
import {
  shouldRetryQuery,
  shouldShowPageError,
} from "../../../../src/client/shared/lib/queryErrors";

const forbidden = new ApiError(403, "no");
const broken = new ApiError(500, "down");

describe("shouldRetryQuery", () => {
  it.each([401, 403, 404])("does not repeat a %i", (status) => {
    expect(shouldRetryQuery(0, new ApiError(status, "x"))).toBe(false);
  });

  it("tries anything else once more", () => {
    expect(shouldRetryQuery(0, broken)).toBe(true);
    expect(shouldRetryQuery(0, new TypeError("Failed to fetch"))).toBe(true);
    expect(shouldRetryQuery(1, broken)).toBe(false);
  });
});

describe("shouldShowPageError", () => {
  const query = (errors?: "page" | "section" | "self", data?: unknown) => ({
    state: { data },
    meta: errors ? { errors } : undefined,
  });

  it("replaces the page by default, whatever failed", () => {
    expect(shouldShowPageError(broken, query())).toBe(true);
    expect(shouldShowPageError(forbidden, query())).toBe(true);
  });

  it("lets a section explain a missing permission, but not a failure", () => {
    expect(shouldShowPageError(forbidden, query("section"))).toBe(false);
    expect(shouldShowPageError(broken, query("section"))).toBe(true);
  });

  it("leaves self-handled queries alone", () => {
    expect(shouldShowPageError(broken, query("self"))).toBe(false);
  });

  it("keeps what is on screen when a refresh fails, even if it is empty", () => {
    expect(shouldShowPageError(broken, query("page", []))).toBe(false);
    expect(shouldShowPageError(broken, query("page", null))).toBe(false);
  });
});
