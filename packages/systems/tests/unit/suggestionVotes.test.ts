import { beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ find: vi.fn(), save: vi.fn() }));
vi.mock("@fluxcore/database", () => ({ getPrisma: () => ({ suggestion: { findFirst: mocks.find } }) }));
vi.mock("../../src/suggestions/persistence.js", () => ({ updateSuggestionVotes: mocks.save }));

import { handleSuggestionVote } from "../../src/suggestions/votes.js";

const UP = "\u{1F44D}";
const DOWN = "\u{1F44E}";
type Counted = { emoji: { name: string }; count: number; me: boolean };
function reaction(name: string, counts: Counted[]) {
  const cache = { find: (test: (r: Counted) => boolean) => counts.find(test) };
  const message = { id: "m1", guildId: "g1", fetch: vi.fn() };
  message.fetch.mockResolvedValue({ reactions: { cache } });
  return { emoji: { name }, message } as never;
}

beforeEach(() => vi.resetAllMocks());

it("saves both counts without the bot's own reactions", async () => {
  mocks.find.mockResolvedValue({ id: 7 });
  await handleSuggestionVote(
    reaction(UP, [
      { emoji: { name: UP }, count: 5, me: true },
      { emoji: { name: DOWN }, count: 1, me: true },
    ]),
  );
  expect(mocks.save).toHaveBeenCalledWith(7, 4, 0);
});

it("counts zero once every reaction of a kind is gone", async () => {
  mocks.find.mockResolvedValue({ id: 7 });
  await handleSuggestionVote(reaction(DOWN, []));
  expect(mocks.save).toHaveBeenCalledWith(7, 0, 0);
});

it("ignores other emoji without asking the database, and other messages", async () => {
  await handleSuggestionVote(reaction("star", []));
  expect(mocks.find).not.toHaveBeenCalled();
  mocks.find.mockResolvedValue(null);
  await handleSuggestionVote(reaction(UP, []));
  expect(mocks.save).not.toHaveBeenCalled();
});
