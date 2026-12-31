// @vitest-environment jsdom
import type { ComponentType } from "react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { CatchBoundary } from "@tanstack/react-router";

vi.mock("react-i18next", () => {
  const t = (k: string) => k.replace(/^common:/, "");
  return {
    useTranslation: () => ({ t, i18n: { language: "en" } }),
    Trans: () => null,
  };
});
vi.mock("@tanstack/react-router", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tanstack/react-router")>()),
  useParams: () => ({ guildId: "g1" }),
  useSearch: () => ({}),
  useNavigate: () => vi.fn(),
  useBlocker: () => ({}),
  Link: ({ children }: { children: React.ReactNode }) => <a href="/">{children}</a>,
}));

import { createQueryClient } from "../../../src/client/shared/lib/queryClient";
import { PageError } from "../../../src/client/shared/components/PageError";
import { TooltipProvider } from "../../../src/client/shared/ui/tooltip";
import { CommandsPage } from "../../../src/client/routes/guild/$guildId/commands";
import { GiveawaysPage } from "../../../src/client/routes/guild/$guildId/giveaways";
import { LevelingPage } from "../../../src/client/routes/guild/$guildId/leveling";
import { LogsPage } from "../../../src/client/routes/guild/$guildId/logs";
import { OverviewPage } from "../../../src/client/routes/guild/$guildId/overview";
import { PermissionsPage } from "../../../src/client/routes/guild/$guildId/permissions";
import { RolesPage } from "../../../src/client/routes/guild/$guildId/roles";
import { RulesPage } from "../../../src/client/routes/guild/$guildId/rules";
import { ScheduledMessagesPage } from "../../../src/client/routes/guild/$guildId/scheduled";
import { SecurityPage } from "../../../src/client/routes/guild/$guildId/security";
import { SettingsPage } from "../../../src/client/routes/guild/$guildId/settings";
import { StarboardPage } from "../../../src/client/routes/guild/$guildId/starboard";
import { SuggestionsPage } from "../../../src/client/routes/guild/$guildId/suggestions";
import { TempVoicePage } from "../../../src/client/routes/guild/$guildId/tempvoice";
import { TicketsPage } from "../../../src/client/routes/guild/$guildId/tickets";
import { WarningsPage } from "../../../src/client/routes/guild/$guildId/warnings";
import { WelcomePage } from "../../../src/client/routes/guild/$guildId/welcome";
import { IndexPage } from "../../../src/client/routes/index";

type Reply = { status: number; body: unknown };
const DOWN: Reply = { status: 500, body: { error: "raw server text" } };
const FORBIDDEN: Reply = { status: 403, body: { error: "raw server text" } };

let respond: (path: string) => Reply;

beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  };
  Element.prototype.scrollIntoView ??= () => {};
});

beforeEach(() => {
  respond = () => DOWN;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (path: string) => {
      const { status, body } = respond(path);
      return new Response(JSON.stringify(body), { status });
    }),
  );
  // React reports every error a boundary catches; these are the point of the test.
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function open(Page: ComponentType) {
  const client = createQueryClient();
  client.setDefaultOptions({ queries: { ...client.getDefaultOptions().queries, retryDelay: 0 } });
  return render(
    <QueryClientProvider client={client}>
      <TooltipProvider>
        <CatchBoundary getResetKey={() => "test"} errorComponent={PageError}>
          <Page />
        </CatchBoundary>
      </TooltipProvider>
    </QueryClientProvider>,
  );
}

const PAGES: [string, ComponentType][] = [
  ["Overview", OverviewPage],
  ["Automation", RulesPage],
  ["Temp Voice", TempVoicePage],
  ["Welcome", WelcomePage],
  ["Warnings", WarningsPage],
  ["Role Panels", RolesPage],
  ["Leveling", LevelingPage],
  ["Scheduled", ScheduledMessagesPage],
  ["Commands", CommandsPage],
  ["Security", SecurityPage],
  ["Tickets", TicketsPage],
  ["Giveaways", GiveawaysPage],
  ["Suggestions", SuggestionsPage],
  ["Starboard", StarboardPage],
  ["Logs", LogsPage],
  ["Permissions", PermissionsPage],
  ["Settings", SettingsPage],
];

describe("a page whose data failed to load", () => {
  it.each(PAGES)("%s says so and offers no form to save", async (_name, Page) => {
    open(Page);
    expect(await screen.findByText("load.title")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "actions.retry" })).toBeInTheDocument();
    expect(screen.queryByRole("switch")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /save/i })).not.toBeInTheDocument();
    expect(screen.queryByText("raw server text")).not.toBeInTheDocument();
  });

  it("asks again on Retry", async () => {
    open(CommandsPage);
    const retry = await screen.findByRole("button", { name: "actions.retry" });
    respond = () => ({ status: 200, body: [] });
    fireEvent.click(retry);
    await waitFor(() => expect(screen.queryByText("load.title")).not.toBeInTheDocument());
    expect(await screen.findByText("title")).toBeInTheDocument();
  });

  it("explains a page you have no permission for, without a pointless Retry", async () => {
    respond = () => FORBIDDEN;
    open(CommandsPage);
    expect(await screen.findByText("load.noAccess")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "actions.retry" })).not.toBeInTheDocument();
  });

  it("does not blame the connection when the page itself crashes", () => {
    open(() => {
      throw new Error("bug");
    });
    expect(screen.getByText("accessibility.error")).toBeInTheDocument();
    expect(screen.queryByText("load.title")).not.toBeInTheDocument();
  });
});

describe("staff who can see the list but not the settings", () => {
  const LISTS: Record<string, unknown> = {
    warnings: { warnings: [], total: 4, serverTotal: 4 },
    tickets: { tickets: [], total: 4, counts: { total: 9, open: 3, claimed: 1 } },
    suggestions: { suggestions: [], total: 4 },
    leaderboard: { entries: [], leaderboard: [], users: [], total: 4, page: 1, limit: 25 },
    starboard: { entries: [], total: 4, page: 1 },
  };

  beforeEach(() => {
    respond = (path) => {
      const last = path.split("?")[0].split("/").pop() ?? "";
      return last in LISTS ? { status: 200, body: LISTS[last] } : FORBIDDEN;
    };
  });

  it.each([
    ["Warnings", WarningsPage, "tabs.settings"],
    ["Warnings escalation", WarningsPage, "tabs.escalation"],
    ["Tickets", TicketsPage, "tabs.settings"],
    ["Tickets panels", TicketsPage, "tabs.panelBuilder"],
    ["Suggestions", SuggestionsPage, "tabs.settings"],
    ["Leveling", LevelingPage, "tabs.settings"],
    ["Leveling rewards", LevelingPage, "tabs.roleRewards"],
    ["Leveling multipliers", LevelingPage, "tabs.multipliers"],
    ["Starboard", StarboardPage, "tabs.settings"],
  ] as [string, ComponentType, string][])("%s: the section says so", async (_name, Page, tab) => {
    open(Page);
    fireEvent.mouseDown(await screen.findByRole("tab", { name: tab }), { button: 0 });
    // The settings tab stays mounted behind the others, to keep unsaved edits.
    const panel = () => {
      const active = document.querySelector<HTMLElement>('[role="tabpanel"][data-state="active"]');
      if (!active) throw new Error("no tab is open");
      return within(active);
    };
    expect(await waitFor(() => panel().getByText("load.noAccess"))).toBeInTheDocument();
    expect(panel().queryByRole("button")).not.toBeInTheDocument();
    expect(screen.queryByRole("switch")).not.toBeInTheDocument();
    expect(screen.queryByText("labels.disabled")).not.toBeInTheDocument();
    expect(screen.queryByText("stats.disabled")).not.toBeInTheDocument();
  });

  it("counts it can't see are a dash, and ones it can are real", async () => {
    open(WarningsPage);
    expect(await screen.findByText("4")).toBeInTheDocument();
    await waitFor(() => expect(screen.getAllByText("\u2014")).toHaveLength(1));
  });
});

describe("the server list", () => {
  const user = { id: "1", userId: "1", username: "mod", avatar: null };

  it("does not claim you have no servers when the list failed", async () => {
    respond = (path) => (path === "/auth/me" ? { status: 200, body: user } : DOWN);
    open(IndexPage);
    expect(await screen.findByText("load.title")).toBeInTheDocument();
    expect(screen.queryByText("empty.title")).not.toBeInTheDocument();
  });

  it("does not show the landing page to someone whose sign-in could not be checked", async () => {
    open(IndexPage);
    expect(await screen.findByText("load.title")).toBeInTheDocument();
  });
});
