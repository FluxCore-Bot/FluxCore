import { beforeEach, expect, it, vi } from "vitest";

const toast = vi.hoisted(() => ({ success: vi.fn(), warning: vi.fn() }));
vi.mock("sonner", () => ({ toast }));
vi.mock("i18next", () => ({ default: { t: (key: string) => `text of ${key}` } }));

import { toastOutcome } from "../../../../src/client/shared/lib/toastOutcome";

beforeEach(() => vi.resetAllMocks());

it("reports plain success", () => {
  toastOutcome("Giveaway ended", {});
  expect(toast.success).toHaveBeenCalledWith("Giveaway ended");
  expect(toast.warning).not.toHaveBeenCalled();
});

it("does not look like success when Discord could not be updated", () => {
  toastOutcome("Giveaway ended", { warning: "errors:bot.channelMissing" });
  expect(toast.success).not.toHaveBeenCalled();
  expect(toast.warning).toHaveBeenCalledWith("Giveaway ended", {
    description: "text of errors:bot.channelMissing",
  });
});
