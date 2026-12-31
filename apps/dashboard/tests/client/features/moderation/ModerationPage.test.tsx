// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach, beforeAll } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { CASES_PER_PAGE } from "@fluxcore/systems/moderation/constants";
import type { ModCase } from "../../../../src/client/shared/lib/schemas";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (k: string, o?: { id?: number | string; total?: number | string; name?: string }) => {
      const value = o?.id ?? o?.total ?? o?.name;
      return value === undefined ? k : `${k}#${value}`;
    },
    i18n: { language: "en" },
  }),
}));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { parseCaseSearch } from "../../../../src/client/features/moderation/lib/caseSearch";
import { ModerationPage } from "../../../../src/client/routes/guild/$guildId/moderation";

function makeCase(overrides: Partial<ModCase> = {}): ModCase {
  return {
    id: 9001,
    number: 1281,
    guildId: "g1",
    targetId: "284719203847561200",
    moderatorId: "193847562019384700",
    action: "kick",
    reason: "Raid account",
    duration: null,
    expiresAt: null,
    active: true,
    createdAt: "2026-12-30T10:00:00.000Z",
    unbanFailedAt: null,
    edits: [],
    ...overrides,
  };
}

type Reply = { status: number; body: unknown };
const ok = (body: unknown): Reply => ({ status: 200, body });
const fail = (status: number): Reply => ({ status, body: { error: "raw server text" } });

const permissions = (granted: string[]) =>
  ok({ permissions: granted, effectivePermissions: granted, roles: [], isOwner: false, requirePermissions: true });

/** Replies keyed by "METHOD path", each overridable per test. */
let replies: Record<string, Reply>;
let requests: string[];

beforeAll(() => {
  Element.prototype.scrollIntoView ??= function scrollIntoView(): void {};
  Element.prototype.hasPointerCapture ??= function hasPointerCapture(): boolean {
    return false;
  };
  globalThis.ResizeObserver ??= class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  };
});

beforeEach(() => {
  vi.clearAllMocks();
  document.cookie = "csrf_token=test";
  requests = [];
  replies = {
    "GET /cases": ok({ cases: [makeCase()], total: 47 }),
    "GET /cases/stats": ok({ total: 47, activeTempbans: 7, last24h: 5 }),
    "GET /mod-settings": ok({ guildId: "g1", dmOnPunishment: true, modLogChannelId: null }),
    "GET /channels": ok([]),
    "GET /members": ok([]),
    "GET /my-permissions": permissions(["*"]),
    "GET /warnings": ok({ warnings: [], total: 3, serverTotal: 34 }),
  };
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    const [path] = url.replace("/api/guilds/g1", "").split("?");
    const key = `${init?.method ?? "GET"} ${path}`;
    requests.push(`${init?.method ?? "GET"} ${url}`);
    const reply = replies[key] ?? fail(404);
    return new Response(JSON.stringify(reply.body), { status: reply.status });
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function renderPage(query = "") {
  const client = new QueryClient({ defaultOptions: { queries: { retryDelay: 0 } } });
  const rootRoute = createRootRoute();
  const guildRoute = createRoute({ getParentRoute: () => rootRoute, path: "/guild/$guildId" });
  const router = createRouter({
    routeTree: rootRoute.addChildren([
      guildRoute.addChildren([
        createRoute({
          getParentRoute: () => guildRoute,
          path: "/moderation",
          validateSearch: parseCaseSearch,
          component: ModerationPage,
        }),
        createRoute({ getParentRoute: () => guildRoute, path: "/warnings" }),
        createRoute({ getParentRoute: () => guildRoute, path: "/members/$userId" }),
      ]),
    ]),
    history: createMemoryHistory({ initialEntries: [`/guild/g1/moderation${query}`] }),
  });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider<typeof router> router={router} />
    </QueryClientProvider>,
  );
  return router;
}

const statCard = (label: string) => screen.getByText(label).parentElement;

describe("ModerationPage cases", () => {
  it("asks the server for the page size it paginates by", async () => {
    renderPage();
    await screen.findByText("#1281");
    const list = requests.find((r) => r.includes("/cases?"));
    expect(list).toContain(`limit=${CASES_PER_PAGE}`);
  });

  it("shows server-wide totals, not counts of the visible page", async () => {
    renderPage();
    await screen.findByText("stats.activeTempbans");
    await waitFor(() => expect(statCard("stats.activeTempbans")).toHaveTextContent("7"));
    expect(statCard("stats.totalCases")).toHaveTextContent("47");
    expect(statCard("stats.last24h")).toHaveTextContent("5");
  });

  it("reports a failed load instead of an empty server, and recovers on retry", async () => {
    replies["GET /cases"] = fail(500);
    replies["GET /cases/stats"] = fail(500);
    renderPage();

    expect(await screen.findByText("loadError.title")).toBeInTheDocument();
    expect(screen.queryByText("table.noCases")).not.toBeInTheDocument();
    await waitFor(() => expect(statCard("stats.totalCases")).toHaveTextContent("\u2014"));
    expect(statCard("stats.totalCases")).not.toHaveTextContent("0");

    replies["GET /cases"] = ok({ cases: [makeCase()], total: 1 });
    await userEvent.click(screen.getByRole("button", { name: "common:actions.retry" }));
    expect(await screen.findByText("#1281")).toBeInTheDocument();
    expect(screen.queryByText("loadError.title")).not.toBeInTheDocument();
  });

  it("says access is missing, without offering a retry, when cases are forbidden", async () => {
    replies["GET /cases"] = fail(403);
    renderPage();
    expect(await screen.findByText("loadError.noAccess")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "common:actions.retry" })).not.toBeInTheDocument();
  });
});

describe("ModerationPage deletion", () => {
  async function openDelete() {
    await userEvent.click(await screen.findByRole("button", { name: "deleteCase #1281" }));
    return screen.findByRole("dialog");
  }

  it("identifies the case and deletes it", async () => {
    replies["DELETE /cases/9001"] = ok({ success: true });
    renderPage();
    const dialog = await openDelete();
    expect(dialog).toHaveTextContent("deleteDialog.title#1281");
    expect(dialog).toHaveTextContent("actions.kick");
    expect(dialog).toHaveTextContent("284719203847561200");
    expect(dialog).toHaveTextContent("Raid account");

    await userEvent.click(within(dialog).getByRole("button", { name: "deleteCase" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    expect(requests).toContain("DELETE /api/guilds/g1/cases/9001");
  });

  it("explains, and offers no delete, for an active tempban", async () => {
    replies["GET /cases"] = ok({
      cases: [makeCase({ action: "tempban", expiresAt: "2027-01-05T10:00:00.000Z" })],
      total: 1,
    });
    renderPage();
    const dialog = await openDelete();
    expect(dialog).toHaveTextContent("deleteDialog.blockedDesc");
    expect(dialog).toHaveTextContent("deleteDialog.expires");
    expect(within(dialog).queryByRole("button", { name: "deleteCase" })).not.toBeInTheDocument();
  });

  it("allows deleting a tempban that has ended", async () => {
    replies["GET /cases"] = ok({ cases: [makeCase({ action: "tempban", active: false })], total: 1 });
    renderPage();
    const dialog = await openDelete();
    expect(within(dialog).getByRole("button", { name: "deleteCase" })).toBeInTheDocument();
  });

  it("explains a refusal from the server", async () => {
    replies["DELETE /cases/9001"] = fail(409);
    renderPage();
    const dialog = await openDelete();
    await userEvent.click(within(dialog).getByRole("button", { name: "deleteCase" }));
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("deleteDialog.blockedTitle#1281", {
        description: "deleteDialog.blockedDesc",
      }),
    );
  });
});

describe("ModerationPage settings", () => {
  it("shows the server's real values", async () => {
    renderPage("?tab=settings");
    expect(await screen.findByRole("switch", { name: "settings.dmOnPunishment" })).toBeChecked();
  });

  it("shows no invented values when access is refused", async () => {
    replies["GET /mod-settings"] = fail(403);
    renderPage("?tab=settings");
    expect(await screen.findByText("settings.noAccess")).toBeInTheDocument();
    expect(screen.queryByRole("switch")).not.toBeInTheDocument();
  });

  it("offers a retry when settings fail to load", async () => {
    replies["GET /mod-settings"] = fail(500);
    renderPage("?tab=settings");
    expect(await screen.findByText("settings.loadFailed")).toBeInTheDocument();
    expect(screen.queryByRole("switch")).not.toBeInTheDocument();
    replies["GET /mod-settings"] = ok({ guildId: "g1", dmOnPunishment: false, modLogChannelId: null });
    await userEvent.click(screen.getByRole("button", { name: "common:actions.retry" }));
    expect(await screen.findByRole("switch")).not.toBeChecked();
  });

  it("moves the switch at once and confirms the save", async () => {
    let finish = (): void => {};
    const saved = new Promise<void>((resolve) => { finish = resolve; });
    replies["PUT /mod-settings"] = ok({ guildId: "g1", dmOnPunishment: false, modLogChannelId: null });
    const respond = globalThis.fetch;
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
      if (init?.method === "PUT") await saved;
      return respond(url, init);
    });
    renderPage("?tab=settings");
    const toggle = await screen.findByRole("switch");
    await userEvent.click(toggle);
    await waitFor(() => expect(toggle).not.toBeChecked());
    expect(toast.success).not.toHaveBeenCalled();
    replies["GET /mod-settings"] = replies["PUT /mod-settings"];
    finish();
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("settings:actionSystem.saved"));
  });

  it("says so when a change is not saved", async () => {
    replies["PUT /mod-settings"] = fail(500);
    renderPage("?tab=settings");
    const toggle = await screen.findByRole("switch");
    await userEvent.click(toggle);
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("toast.settingFailed"));
    await waitFor(() => expect(toggle).toBeChecked());
  });
});

const TARGET = "284719203847561200";
const MODERATOR = "193847562019384700";
const ada = { id: TARGET, username: "ada", displayName: "Ada", avatar: null };
const mod = { id: MODERATOR, username: "mo", displayName: "Mo", avatar: null };

describe("ModerationPage case rows", () => {
  it("shows people by name, keeping the target's id", async () => {
    replies["GET /members"] = ok([ada, mod]);
    renderPage();
    expect(await screen.findByText("Ada")).toBeInTheDocument();
    expect(screen.getByText("Mo")).toBeInTheDocument();
    expect(screen.getByText(TARGET)).toBeInTheDocument();
  });

  it("falls back to ids for people nobody can name", async () => {
    renderPage();
    expect(await screen.findByText(TARGET)).toBeInTheDocument();
    expect(screen.getByText(MODERATOR)).toBeInTheDocument();
  });

  it("opens a case to its full reason", async () => {
    const reason = "Spamming invite links after two verbal warnings";
    replies["GET /cases"] = ok({ cases: [makeCase({ reason })], total: 1 });
    renderPage();
    const toggle = await screen.findByRole("button", { name: "details#1281" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.getAllByText(reason)).toHaveLength(1);
    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(screen.getAllByText(reason)).toHaveLength(2);
  });

  it("says when a tempban could not be lifted", async () => {
    replies["GET /cases"] = ok({
      cases: [
        makeCase({
          action: "tempban",
          active: false,
          expiresAt: "2026-01-01T00:00:00.000Z",
          unbanFailedAt: "2026-01-02T00:00:00.000Z",
        }),
      ],
      total: 1,
    });
    renderPage();
    expect(await screen.findByText("status.unbanFailed")).toBeInTheDocument();
  });

  it("offers view-only staff the details but no edit or delete", async () => {
    replies["GET /my-permissions"] = permissions(["moderation.cases.view"]);
    renderPage();
    expect(await screen.findByRole("button", { name: "details#1281" })).toBeInTheDocument();
    await waitFor(() => expect(requests.some((r) => r.includes("/my-permissions"))).toBe(true));
    expect(screen.queryByRole("button", { name: /editReason|deleteCase/ })).not.toBeInTheDocument();
    expect(screen.queryByText("table.controls")).not.toBeInTheDocument();
  });
});

describe("ModerationPage details panel", () => {
  const two = () =>
    ok({
      cases: [makeCase({ reason: "First" }), makeCase({ id: 9000, number: 1280, reason: "Second" })],
      total: 2,
    });

  it("opens from anywhere on the row and moves through the list", async () => {
    replies["GET /cases"] = two();
    renderPage();
    await userEvent.click(await screen.findByText("First"));
    const panel = await screen.findByRole("dialog", { name: "details#1281" });
    expect(within(panel).getByRole("button", { name: "pagination.previous" })).toBeDisabled();
    await userEvent.click(within(panel).getByRole("button", { name: "pagination.next" }));
    expect(await screen.findByRole("dialog", { name: "details#1280" })).toHaveTextContent("Second");
  });

  it("leaves the list usable, so another case is one click away", async () => {
    replies["GET /cases"] = two();
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "details#1281" }));
    await screen.findByRole("dialog", { name: "details#1281" });
    await userEvent.click(screen.getByRole("button", { name: "details#1280" }));
    expect(await screen.findByRole("dialog", { name: "details#1280" })).toBeInTheDocument();
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
  });

  it("closes with Esc and returns to the case's button", async () => {
    renderPage();
    const button = await screen.findByRole("button", { name: "details#1281" });
    await userEvent.click(button);
    await screen.findByRole("dialog");
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(button).toHaveFocus();
  });

  it("does not open when a row's own button is used", async () => {
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: `showCases#${TARGET}` }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("offers view-only staff no changes there either", async () => {
    replies["GET /my-permissions"] = permissions(["moderation.cases.view"]);
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "details#1281" }));
    const panel = await screen.findByRole("dialog");
    expect(within(panel).queryByRole("button", { name: /editReason|deleteCase/ })).not.toBeInTheDocument();
  });
});

describe("ModerationPage member filter", () => {
  const caseRequests = () => requests.filter((r) => r.includes("/cases?"));
  async function openFilter() {
    await screen.findByText("#1281");
    await userEvent.click(screen.getByRole("button", { name: /^common:labels.member:/ }));
    return screen.findByRole("textbox", { name: "common:actions.search" });
  }

  it("finds a member by name and links to their warnings", async () => {
    replies["GET /members"] = ok([ada]);
    renderPage();
    const input = await openFilter();
    const before = caseRequests().length;
    await userEvent.type(input, "ada");
    expect(input).toHaveValue("ada");
    expect(input).toHaveFocus();
    expect(caseRequests()).toHaveLength(before);

    await userEvent.click(await screen.findByRole("button", { name: /Ada\s*@ada/ }));
    await waitFor(() => expect(caseRequests().at(-1)).toContain(`userId=${TARGET}`));
    const link = await screen.findByRole("link", { name: "memberWarnings#3" });
    expect(link).toHaveAttribute("href", expect.stringContaining(TARGET));
    expect(screen.getByRole("link", { name: "common:history.title" })).toHaveAttribute(
      "href",
      `/guild/g1/members/${TARGET}`,
    );
  });

  it("accepts a pasted id or mention for someone who has left", async () => {
    renderPage();
    const input = await openFilter();
    await userEvent.type(input, `  <@${TARGET}> {Enter}`);
    await waitFor(() => expect(caseRequests().at(-1)).toContain(`userId=${TARGET}`));
  });

  it("clears back to everyone", async () => {
    renderPage();
    await userEvent.type(await openFilter(), `${TARGET}{Enter}`);
    await userEvent.click(await screen.findByRole("button", { name: "common:form.removeItem" }));
    expect(await screen.findByRole("button", { name: /filter.anyMember$/ })).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("hides the warnings link from staff who cannot view warnings", async () => {
    replies["GET /my-permissions"] = permissions(["moderation.cases.*"]);
    renderPage();
    await userEvent.type(await openFilter(), `${TARGET}{Enter}`);
    await waitFor(() => expect(caseRequests().at(-1)).toContain(`userId=${TARGET}`));
    expect(screen.queryByRole("link", { name: /memberWarnings/ })).not.toBeInTheDocument();
  });
});

describe("ModerationPage state in the URL", () => {
  const lastCases = () => requests.filter((r) => r.includes("/cases?")).at(-1) ?? "";

  it("restores filters, order and page from a shared link", async () => {
    renderPage(`?user=%22${TARGET}%22&moderator=%22${MODERATOR}%22&action=ban&from=2026-12-26&to=2026-12-27&order=asc&page=3`);
    await screen.findByText("#1281");
    const query = new URLSearchParams(lastCases().split("?")[1]);
    expect(Object.fromEntries(query)).toMatchObject({
      userId: TARGET,
      moderatorId: MODERATOR,
      action: "ban",
      order: "asc",
      page: "3",
      from: new Date(2026, 11, 26).toISOString(),
      to: new Date(2026, 11, 28).toISOString(),
    });
  });

  it("keeps the page in the URL, and drops it when a filter changes", async () => {
    const router = renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "pagination.next" }));
    await waitFor(() => expect(router.state.location.search).toMatchObject({ page: 2 }));
    await userEvent.click(screen.getByRole("button", { name: `showCases#${TARGET}` }));
    await waitFor(() => expect(router.state.location.search).toMatchObject({ user: TARGET }));
    expect(router.state.location.search.page).toBeUndefined();
  });

  it("steps back when the page is past the end of the list", async () => {
    replies["GET /cases"] = ok({ cases: [], total: 11 });
    const router = renderPage("?page=5");
    await waitFor(() => expect(router.state.location.search).toMatchObject({ page: 2 }));
  });

  it("sorts by date from the column header", async () => {
    renderPage();
    const header = await screen.findByRole("columnheader", { name: "table.date" });
    expect(header).toHaveAttribute("aria-sort", "descending");
    await userEvent.click(within(header).getByRole("button"));
    await waitFor(() => expect(lastCases()).toContain("order=asc"));
  });
});

describe("ModerationPage empty states", () => {
  beforeEach(() => {
    replies["GET /cases"] = ok({ cases: [], total: 0 });
  });

  it("explains where cases come from on a new server", async () => {
    renderPage();
    expect(await screen.findByText("empty.title")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "filter.clear" })).not.toBeInTheDocument();
  });

  it("offers to clear filters that match nothing", async () => {
    const router = renderPage("?action=ban");
    expect(await screen.findByText("table.noCasesDesc")).toBeInTheDocument();
    await userEvent.click(screen.getAllByRole("button", { name: "filter.clear" })[0]);
    expect(await screen.findByText("empty.title")).toBeInTheDocument();
    expect(router.state.location.search.action).toBeUndefined();
  });
});

describe("ModerationPage editing", () => {
  const openEdit = async () => {
    const button = await screen.findByRole("button", { name: "editReason #1281" });
    await userEvent.click(button);
    return { button, field: await screen.findByRole("textbox", { name: "table.reason" }) };
  };
  const save = () => screen.getByRole("button", { name: "common:actions.save" });

  it("saves a trimmed correction and returns focus to its button", async () => {
    replies["PUT /cases/9001"] = ok(makeCase());
    renderPage();
    const { button, field } = await openEdit();
    expect(save()).toBeDisabled();
    await userEvent.type(field, " again ");
    await userEvent.click(save());
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("toast.caseUpdated"));
    await waitFor(() => expect(button).toHaveFocus());
  });

  it("explains why an empty or oversized reason cannot be saved", async () => {
    renderPage();
    const { field } = await openEdit();
    await userEvent.clear(field);
    expect(screen.getByText("editDialog.required")).toBeInTheDocument();
    expect(save()).toBeDisabled();
    await userEvent.click(field);
    await userEvent.paste("x".repeat(501));
    expect(screen.getByText("editDialog.tooLong")).toBeInTheDocument();
    expect(save()).toBeDisabled();
  });

  it("keeps the text after Esc, and discards it on Cancel", async () => {
    renderPage();
    const { field } = await openEdit();
    await userEvent.type(field, "!");
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    expect((await openEdit()).field).toHaveValue("Raid account!");
    expect(screen.getByText("editDialog.restored")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "common:actions.cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect((await openEdit()).field).toHaveValue("Raid account");
  });

  it.each([
    [404, "problem.gone"],
    [403, "problem.forbidden"],
    [500, "problem.retry"],
  ])("explains a %i in the reader's language and keeps the text", async (status, why) => {
    replies["PUT /cases/9001"] = fail(status);
    renderPage();
    const { field } = await openEdit();
    await userEvent.type(field, "!");
    await userEvent.click(save());
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("toast.updateFailed", { description: `#1281: ${why}` }),
    );
    expect(field).toHaveValue("Raid account!");
  });

  it("shows who changed a reason and what it said", async () => {
    replies["GET /members"] = ok([ada, mod]);
    replies["GET /cases"] = ok({
      cases: [
        makeCase({
          edits: [{ id: 1, editorId: MODERATOR, previousReason: "Typo", createdAt: "2026-12-31T10:00:00.000Z" }],
        }),
      ],
      total: 1,
    });
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "details#1281" }));
    expect(await screen.findByText(/edited#Mo/)).toBeInTheDocument();
    expect(screen.getByText("Typo")).toBeInTheDocument();
  });
});

describe("ModerationPage layout", () => {
  it("hides the settings tab from staff who cannot manage them", async () => {
    replies["GET /my-permissions"] = permissions(["moderation.cases.*"]);
    renderPage();
    await screen.findByRole("button", { name: "deleteCase #1281" });
    expect(screen.queryByRole("tab")).not.toBeInTheDocument();
  });

  it("stacks cases on narrow screens instead of a wide table", async () => {
    vi.stubGlobal("matchMedia", () => ({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    renderPage();
    expect(await screen.findByRole("button", { name: "details#1281" })).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "editReason #1281" })).toBeInTheDocument();
  });

  it("warns that the chosen log channel is gone", async () => {
    replies["GET /mod-settings"] = ok({ guildId: "g1", dmOnPunishment: true, modLogChannelId: "9" });
    renderPage("?tab=settings");
    expect(await screen.findByText("settings.channelMissing")).toBeInTheDocument();
  });
});

describe("ModerationPage help", () => {
  const botInfo = (docsUrl: string | null) =>
    vi.stubGlobal("fetch", ((respond) => async (url: string, init?: RequestInit) =>
      url === "/api/bot-info"
        ? new Response(JSON.stringify({ clientId: "1", inviteUrl: "", latency: 1, docsUrl }))
        : respond(url, init))(globalThis.fetch));

  it("links to the guide when the docs are hosted", async () => {
    botInfo("https://docs.example.com");
    renderPage();
    expect(await screen.findByRole("link", { name: "landing:footer.links.documentation" }))
      .toHaveAttribute("href", "https://docs.example.com/guide/features/moderation");
  });

  it("shows no dead link when they are not", async () => {
    botInfo(null);
    renderPage();
    await screen.findByText("#1281");
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });
});
