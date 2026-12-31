import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@fluxcore/config", () => ({
  config: {
    token: "test-token",
    clientId: "test-client-id",
    guildId: undefined,
    logLevel: "info",
  },
}));

vi.mock("@fluxcore/utils", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@fluxcore/utils")>();
  return {
    ...actual,
  };
});

const mockDecide = vi.fn();
vi.mock("@fluxcore/systems/suggestions/decide", () => ({
  decideSuggestion: (...args: unknown[]) => mockDecide(...args),
}));

vi.mock("@fluxcore/systems/suggestions/constants", () => ({
  STATUS_COLORS: { pending: 0xffa500, approved: 0x57f287, denied: 0xed4245, implemented: 0x5865f2 },
  STATUS_LABELS: { pending: "Pending", approved: "Approved", denied: "Denied", implemented: "Implemented" },
}));

vi.mock("@fluxcore/systems/suggestions/types", () => ({}));

const suggestionModule = await import("../../../../src/features/suggestions/commands/suggestion.js");
const command = suggestionModule.default;

function createMockInteraction({
  guildId = "guild-123",
  subcommand = "approve",
  suggestionId = 42,
  reason = null as string | null,
}: {
  guildId?: string | null;
  subcommand?: string;
  suggestionId?: number;
  reason?: string | null;
} = {}) {
  return {
    options: {
      getSubcommand: vi.fn().mockReturnValue(subcommand),
      getInteger: vi.fn().mockReturnValue(suggestionId),
      getString: vi.fn().mockReturnValue(reason),
    },
    user: {
      id: "mod-222",
      displayName: "ModUser",
    },
    guildId,
    guild: { name: "Test Guild" },
    client: {},
    member: {
      permissions: {
        has: vi.fn().mockReturnValue(true),
      },
    },
    reply: vi.fn(),
    deferReply: vi.fn(),
    editReply: vi.fn(),
  };
}

describe("suggestion command", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockDecide.mockResolvedValue({ suggestion: { id: 42 } });
  });

  it("has correct command metadata", () => {
    expect(command.data.name).toBe("suggestion");
    expect(command.category).toBe("Suggestions");
  });

  it("rejects when used outside a guild", async () => {
    const interaction = createMockInteraction({ guildId: null });
    await command.execute(interaction as never);

    expect(interaction.reply).toHaveBeenCalledWith(
      expect.objectContaining({ ephemeral: true }),
    );
    expect(interaction.deferReply).not.toHaveBeenCalled();
  });

  it("approves a suggestion on happy path", async () => {
    const interaction = createMockInteraction({ subcommand: "approve", reason: "Great idea" });
    await command.execute(interaction as never);

    expect(interaction.deferReply).toHaveBeenCalledWith({ ephemeral: true });
    expect(mockDecide).toHaveBeenCalledWith(interaction.client, {
      id: 42,
      guildId: "guild-123",
      status: "approved",
      userId: "mod-222",
      reason: "Great idea",
    });
    expect(interaction.editReply).toHaveBeenCalled();
  });

  it("denies a suggestion", async () => {
    const interaction = createMockInteraction({ subcommand: "deny", reason: "Not feasible" });
    await command.execute(interaction as never);

    expect(mockDecide).toHaveBeenCalledWith(interaction.client, {
      id: 42,
      guildId: "guild-123",
      status: "denied",
      userId: "mod-222",
      reason: "Not feasible",
    });
  });

  it("marks a suggestion as implemented", async () => {
    const interaction = createMockInteraction({ subcommand: "implement" });
    await command.execute(interaction as never);

    expect(mockDecide).toHaveBeenCalledWith(interaction.client, {
      id: 42,
      guildId: "guild-123",
      status: "implemented",
      userId: "mod-222",
      reason: undefined,
    });
  });

  it("returns not found for non-existent suggestion", async () => {
    mockDecide.mockResolvedValueOnce(null);

    const interaction = createMockInteraction();
    await command.execute(interaction as never);

    expect(interaction.editReply.mock.calls[0][0].embeds[0].data.title).toBe("Not Found");
  });

  it("handles errors gracefully", async () => {
    mockDecide.mockRejectedValueOnce(new Error("DB error"));

    const interaction = createMockInteraction();
    await command.execute(interaction as never);

    expect(interaction.editReply).toHaveBeenCalled();
  });
});
