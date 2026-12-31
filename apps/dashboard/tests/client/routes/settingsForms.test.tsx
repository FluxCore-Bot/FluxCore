// @vitest-environment jsdom
import type { ComponentType } from "react";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";

vi.mock("react-i18next", () => {
  const t = (k: string, o?: Record<string, unknown>) => {
    const key = k.replace(/^common:/, "");
    return o && !("defaultValue" in o) ? `${key}:${Object.values(o).join(",")}` : key;
  };
  return { useTranslation: () => ({ t, i18n: { language: "en" } }) };
});
vi.mock("@tanstack/react-router", () => ({
  useParams: () => ({ guildId: "g1" }),
  useBlocker: () => ({ status: "idle" }),
  Link: ({ children }: { children: React.ReactNode }) => <a href="/">{children}</a>,
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }));
// Draws on a canvas, which jsdom does not have.
vi.mock("../../../src/client/features/welcome/components/WelcomeImageEditor", () => ({
  WelcomeImageEditor: () => null,
}));

import { createQueryClient } from "../../../src/client/shared/lib/queryClient";
import { TooltipProvider } from "../../../src/client/shared/ui/tooltip";
import { LevelingPage } from "../../../src/client/routes/guild/$guildId/leveling";
import { SecurityPage } from "../../../src/client/routes/guild/$guildId/security";
import { StarboardPage } from "../../../src/client/routes/guild/$guildId/starboard";
import { WelcomePage } from "../../../src/client/routes/guild/$guildId/welcome";

const everything = {
  permissions: ["*"], effectivePermissions: [], roles: [], isOwner: true, requirePermissions: false,
};
const levels = {
  guildId: "g1", enabled: true, xpPerMessage: 15, xpCooldownSeconds: 60, voiceXpEnabled: true, voiceXpPerMinute: 5,
  announceEnabled: true, announceChannel: null, announceMessage: "Hi", noXpChannels: [], noXpRoles: [], xpMultipliers: {},
};
let replies: Record<string, unknown>;
let writes: { path: string; body: unknown }[];

beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  };
});
beforeEach(() => {
  writes = [];
  replies = {
    "my-permissions": everything,
    channels: [], roles: [], leaderboard: { entries: [], total: 0 }, "level-rewards": [], "level-settings": levels,
    starboard: { entries: [], total: 0 },
    "starboard-settings": {
      guildId: "g1", enabled: true, channelId: "c1", emoji: "*", threshold: 3, selfStar: false, ignoredChannels: [],
      nsfwHandling: "ignore",
    },
    "raid-events": { events: [], total: 0 },
    "antiraid-config": {
      guildId: "g1", enabled: true, joinThreshold: 10, joinWindow: 10, joinAction: "kick", accountAgeMinDays: 0,
      accountAgeAction: "kick", antiNukeEnabled: false, antiNukeThreshold: 3, lockdownOnRaid: false,
      whitelistedRoleIds: [], logChannelId: null, lockdownActive: false,
    },
    welcome: {
      guildId: "g1", welcomeEnabled: true, welcomeChannelId: null, welcomeMessage: {}, welcomeMessageStyle: "plain",
      welcomeContent: "Hello", farewellEnabled: false, farewellChannelId: null, farewellMessage: {},
      farewellMessageStyle: "plain", farewellContent: "", dmEnabled: false, dmMessage: {}, autoRoleIds: [],
      welcomeImageEnabled: false, welcomeImageConfig: null, farewellImageEnabled: false, farewellImageConfig: null,
    },
  };
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    const path = url.split("?")[0].split("/").pop() ?? "";
    if (init?.method === "PUT") {
      const body: unknown = JSON.parse(String(init.body));
      writes.push({ path, body });
      return new Response(JSON.stringify(body));
    }
    return new Response(JSON.stringify(replies[path] ?? {}));
  });
});

const open = (Page: ComponentType) =>
  render(
    <QueryClientProvider client={createQueryClient()}>
      <TooltipProvider>
        <Page />
      </TooltipProvider>
    </QueryClientProvider>,
  );
const show = async (tab: string) =>
  fireEvent.mouseDown(await screen.findByRole("tab", { name: tab }), { button: 0 });
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const saveButton = () => screen.queryByRole("button", { name: "actions.save" });

describe("a settings form", () => {
  it("shows its save bar only once something changed, and takes the change back", async () => {
    open(SecurityPage);
    await screen.findByLabelText("joinRate.threshold");
    expect(saveButton()).not.toBeInTheDocument();
    type("joinRate.threshold", "20");
    expect(saveButton()).toBeEnabled();
    fireEvent.click(screen.getByRole("button", { name: "rules:editor.discardChanges" }));
    expect(screen.getByLabelText("joinRate.threshold")).toHaveValue(10);
    expect(saveButton()).not.toBeInTheDocument();
  });

  it.each(["", "1", "500"])("explains why %j joins cannot be saved, instead of saving another number", async (value) => {
    open(SecurityPage);
    await screen.findByLabelText("joinRate.threshold");
    type("joinRate.threshold", value);
    expect(screen.getByText("form.numberRange:2,100")).toBeInTheDocument();
    expect(saveButton()).toBeDisabled();
  });

  it("cannot be changed by staff who may only look", async () => {
    replies["my-permissions"] = { ...everything, isOwner: false, permissions: ["security.config.view"] };
    open(SecurityPage);
    expect(await screen.findByRole("switch", { name: "antiRaid.title" })).toBeDisabled();
    expect(screen.getByLabelText("joinRate.threshold")).toBeDisabled();
  });

  it("keeps unsaved edits while another tab is open", async () => {
    open(StarboardPage);
    await show("tabs.settings");
    await screen.findByLabelText("settings.threshold");
    type("settings.threshold", "7");
    await show("tabs.starredMessages");
    await show("tabs.settings");
    expect(screen.getByLabelText("settings.threshold")).toHaveValue(7);
  });
});

describe("the leveling settings", () => {
  it("are saved together, not while typing", async () => {
    open(LevelingPage);
    await show("tabs.settings");
    await screen.findByLabelText("settings.xpPerMessage");
    type("settings.xpPerMessage", "2");
    type("settings.xpPerMessage", "25");
    type("settings.announceMessage", "Well done");
    expect(writes).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: "actions.save" }));
    await waitFor(() => expect(writes).toHaveLength(1));
    expect(writes[0].body).toMatchObject({ xpPerMessage: 25, announceMessage: "Well done" });
    // A list of its own, which this form must not overwrite.
    expect(writes[0].body).not.toHaveProperty("xpMultipliers");
  });
});

describe("the welcome page", () => {
  it("sends a test only of what is saved", async () => {
    open(WelcomePage);
    const test = await screen.findByRole("button", { name: "sendTest" });
    await waitFor(() => expect(test).toBeEnabled());
    type("messageStyle.contentLabel", "Hello there");
    expect(test).toBeDisabled();
  });

  it("stores each message under its own name", async () => {
    open(WelcomePage);
    await show("tabs.farewell");
    fireEvent.click(await screen.findByRole("switch", { name: "farewell.title" }));
    fireEvent.click(screen.getByRole("button", { name: "actions.save" }));
    await waitFor(() => expect(writes).toHaveLength(1));
    expect(writes[0].body).toMatchObject({ farewellEnabled: true, welcomeEnabled: true, welcomeContent: "Hello" });
  });
});
