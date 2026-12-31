import { describe, it, expect } from "vitest";
import {
  hasFilters,
  parseCaseSearch,
  toApiFilters,
} from "../../../../src/client/features/moderation/lib/caseSearch";

describe("parseCaseSearch", () => {
  it("keeps valid values", () => {
    const search = {
      user: "1", moderator: "2", action: "ban", from: "2026-12-26", to: "2026-12-27",
      order: "asc", page: 3, tab: "settings",
    };
    expect(parseCaseSearch(search)).toEqual(search);
  });

  it("drops anything malformed instead of passing it to the server", () => {
    const parsed = parseCaseSearch({
      user: 5, moderator: "", action: "warn", from: "yesterday", to: "2026-99-99",
      order: "desc", page: -1, tab: "x",
    });
    expect(Object.values(parsed).every((v) => v === undefined)).toBe(true);
  });
});

describe("hasFilters", () => {
  it("ignores order, page and tab, which hide nothing", () => {
    expect(hasFilters({ order: "asc", page: 2, tab: "settings" })).toBe(false);
    expect(hasFilters({ from: "2026-12-26" })).toBe(true);
  });
});

describe("toApiFilters", () => {
  it("covers whole days in the reader's time zone, the last one included", () => {
    const filters = toApiFilters({ from: "2026-12-31", to: "2026-12-31" }, 10);
    expect(filters.from).toBe(new Date(2026, 11, 31).toISOString());
    expect(filters.to).toBe(new Date(2027, 0, 1).toISOString());
    expect(filters).toMatchObject({ page: 1, limit: 10 });
  });
});
