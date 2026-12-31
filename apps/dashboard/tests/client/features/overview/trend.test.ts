import { expect, it } from "vitest";
import { everyDay } from "../../../../src/client/features/overview/lib/trend";

const now = Date.parse("2026-12-31T10:00:00.000Z");

it("fills the days on which nothing ran", () => {
  const days = everyDay([{ date: "2026-12-30", success: 3, error: 1 }], 3, now);
  expect(days).toEqual([
    { date: "2026-12-29", success: 0, error: 0 },
    { date: "2026-12-30", success: 3, error: 1 },
    { date: "2026-12-31", success: 0, error: 0 },
  ]);
});

it("keeps the partial first day, so the bars add up to the total", () => {
  const days = everyDay([{ date: "2026-12-28", success: 2, error: 0 }], 3, now);
  expect(days).toHaveLength(4);
  expect(days[0]).toEqual({ date: "2026-12-28", success: 2, error: 0 });
});
