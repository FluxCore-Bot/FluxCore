// @vitest-environment jsdom
import { beforeAll, beforeEach, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import type { ComponentType } from "react";

vi.mock("react-i18next", () => {
  const t = (k: string, o?: Record<string, unknown>) =>
    o?.prize ? `${k}:${String(o.prize)}` : k.replace(/^common:/, "");
  return { useTranslation: () => ({ t, i18n: { language: "en" } }) };
});
vi.mock("@tanstack/react-router", () => ({
  useBlocker: () => ({ status: "idle" }),
  useParams: () => ({ guildId: "g1" }),
  Link: ({ children }: { children: React.ReactNode }) => <a href="/member">{children}</a>,
}));

import { createQueryClient } from "../../../src/client/shared/lib/queryClient";
import { TooltipProvider } from "../../../src/client/shared/ui/tooltip";
import { GiveawaysPage } from "../../../src/client/routes/guild/$guildId/giveaways";
import { LevelingPage } from "../../../src/client/routes/guild/$guildId/leveling";
import { StarboardPage } from "../../../src/client/routes/guild/$guildId/starboard";
import { SuggestionsPage } from "../../../src/client/routes/guild/$guildId/suggestions";

const ADA = "184719203847561200";
const at = "2026-12-30T10:00:00.000Z";
const LONG = `Weekly movie night. ${"Please. ".repeat(60)}The end.`;
const levels = {
  guildId: "g1", enabled: true, xpPerMessage: 15, xpCooldownSeconds: 60, voiceXpEnabled: false, voiceXpPerMinute: 5,
  announceEnabled: true, announceChannel: "c1", announceMessage: "{user}", noXpChannels: [], noXpRoles: [],
  xpMultipliers: { channels: { c1: 2 }, roles: { r1: 3 } },
};
const replies: Record<string, unknown> = {
  members: [{ id: ADA, username: "ada", displayName: "Ada", avatar: null }],
  channels: [{ id: "c1", name: "general", type: 0 }],
  roles: [{ id: "r1", name: "Regular", color: "#a3a6ff" }],
  suggestions: {
    suggestions: [
      {
        id: 1, guildId: "g1", userId: ADA, messageId: null, content: LONG, status: "pending", statusReason: null,
        statusBy: null, upvotes: 3, downvotes: 0, createdAt: at, updatedAt: at,
      },
    ],
    total: 1,
  },
  "suggestion-settings": {
    guildId: "g1", enabled: true, channelId: "c1", dmOnStatusChange: true, autoThread: false, anonymousMode: false,
  },
  giveaways: {
    giveaways: [
      {
        id: 4, guildId: "g1", channelId: "c1", messageId: null, hostId: ADA, prize: "Nitro", winners: 1, endsAt: at,
        ended: true, winnerIds: [ADA], entrantIds: [ADA], requiredRoleIds: [], createdAt: at,
      },
    ],
    total: 1,
  },
  starboard: {
    entries: [
      {
        id: 1, guildId: "g1", originalMessageId: "m1", originalChannelId: "c1", starboardMessageId: "s1",
        authorId: ADA, starCount: 5, createdAt: at,
      },
    ],
    total: 1,
  },
  "starboard-settings": {
    guildId: "g1", enabled: true, channelId: "c1", emoji: "*", threshold: 3, selfStar: false, ignoredChannels: [],
    nsfwHandling: "ignore",
  },
  leaderboard: {
    entries: [{ id: 1, guildId: "g1", userId: ADA, xp: 900, level: 5, messageCount: 60, voiceMinutes: 0, lastMessageXp: null, updatedAt: at }],
    total: 1,
  },
  "level-settings": levels,
  "level-rewards": [{ id: 1, guildId: "g1", level: 5, roleId: "r1" }],
};
const requests: { url: string; method: string }[] = [];

beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  };
});
beforeEach(() => {
  requests.length = 0;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    requests.push({ url, method: init?.method ?? "GET" });
    const last = url.split("?")[0].split("/").pop() ?? "";
    return new Response(JSON.stringify(replies[last] ?? {}));
  });
});

function open(Page: ComponentType, tab?: string) {
  render(
    <QueryClientProvider client={createQueryClient()}>
      <TooltipProvider>
        <Page />
      </TooltipProvider>
    </QueryClientProvider>,
  );
  return tab
    ? screen.findByRole("tab", { name: tab }).then((el) => fireEvent.mouseDown(el, { button: 0 }))
    : Promise.resolve();
}

it("shows a whole suggestion and who made it, also when deciding", async () => {
  await open(SuggestionsPage);
  expect(await screen.findByText("Ada")).toBeInTheDocument();
  expect(screen.getByText(/The end\.$/)).toBeInTheDocument();
  fireEvent.click(await screen.findByRole("button", { name: "actions.approve #1" }));
  expect(within(screen.getByRole("dialog")).getByText(/The end\.$/)).toBeInTheDocument();
});

it("opens a suggestion beside the list and decides on it from there", async () => {
  await open(SuggestionsPage);
  fireEvent.click(await screen.findByRole("button", { name: "details" }));
  const panel = screen.getByRole("dialog", { name: "details" });
  expect(within(panel).getByText(/The end\.$/)).toBeInTheDocument();
  fireEvent.click(await within(panel).findByRole("button", { name: "actions.implement" }));
  expect(screen.getByRole("dialog", { name: "actions.implement" })).toBeInTheDocument();
});

it("offers no decisions to staff who may only read suggestions", async () => {
  replies["my-permissions"] = {
    permissions: ["suggestions.list.view"], effectivePermissions: [], roles: [], isOwner: false, requirePermissions: true,
  };
  await open(SuggestionsPage);
  fireEvent.click(await screen.findByRole("button", { name: "details" }));
  expect(screen.queryByRole("button", { name: /actions\.(approve|reject|implement|delete)/ })).not.toBeInTheDocument();
  delete replies["my-permissions"];
});

it("names giveaway winners and asks before replacing them", async () => {
  await open(GiveawaysPage, "statuses.ended");
  expect(await screen.findByText("Ada")).toBeInTheDocument();
  fireEvent.click(await screen.findByRole("button", { name: "actions.reroll" }));
  const dialog = screen.getByRole("dialog", { name: "rerollTitle:Nitro" });
  expect(requests.some((r) => r.method === "POST")).toBe(false);
  fireEvent.click(within(dialog).getByRole("button", { name: "actions.reroll" }));
  await waitFor(() => expect(requests.some((r) => r.url.endsWith("/giveaways/4/reroll"))).toBe(true));
});

it("links a starred message and names its author and channel", async () => {
  await open(StarboardPage, "tabs.starredMessages");
  expect(await screen.findByText("Ada")).toBeInTheDocument();
  expect(screen.getByText("#general")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "actions.openInDiscord" })).toHaveAttribute(
    "href",
    "https://discord.com/channels/g1/c1/m1",
  );
});

it("names everyone and everything on the leveling page", async () => {
  await open(LevelingPage);
  expect(await screen.findByText("Ada")).toBeInTheDocument();
  fireEvent.mouseDown(screen.getByRole("tab", { name: "tabs.roleRewards" }), { button: 0 });
  expect(await screen.findByText("Regular")).toBeInTheDocument();
  fireEvent.mouseDown(screen.getByRole("tab", { name: "tabs.multipliers" }), { button: 0 });
  expect(await screen.findByText("#general")).toBeInTheDocument();
  expect(screen.getByText("Regular")).toBeInTheDocument();
});

it("shows the channel level-ups are announced in", async () => {
  await open(LevelingPage, "tabs.settings");
  expect(await screen.findByLabelText("labels.channel")).toHaveTextContent("general");
  expect(screen.getByLabelText("settings.announceDest")).toHaveTextContent("settings.announceDestChannel");
});
