import { beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ record: vi.fn() }));
vi.mock("@fluxcore/utils", () => ({ logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
vi.mock("../../src/moderation/autoCase.js", () => ({ recordAutomaticCase: mocks.record }));

import { executeRaidAction } from "../../src/antiraid/actions.js";

const member = (allowed: boolean) =>
  ({
    id: "u1",
    guild: { id: "g1" },
    kickable: allowed,
    bannable: allowed,
    moderatable: allowed,
    kick: vi.fn(),
    ban: vi.fn(),
    timeout: vi.fn(),
  }) as never;

beforeEach(() => vi.resetAllMocks());

it.each(["kick", "ban", "timeout"] as const)("puts an anti-raid %s in the member's history", async (action) => {
  const who = member(true);
  expect(await executeRaidAction(who, action, "Account too new")).toBe(true);
  expect(mocks.record).toHaveBeenCalledWith(
    who,
    expect.objectContaining({ action, reason: "Account too new", ...(action === "timeout" && { duration: 600 }) }),
  );
});

it("records no punishment that did not happen", async () => {
  expect(await executeRaidAction(member(false), "ban", "Account too new")).toBe(false);
  expect(mocks.record).not.toHaveBeenCalled();
});
