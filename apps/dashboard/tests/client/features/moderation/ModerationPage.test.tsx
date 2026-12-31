// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach, beforeAll } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { CASES_PER_PAGE } from "@fluxcore/systems/moderation/constants";
import type { ModCase } from "../../../../src/client/shared/lib/schemas";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (k: string, o?: { id?: number | string; total?: number | string }) => {
      const value = o?.id ?? o?.total;
      return value === undefined ? k : `${k}#${value}`;
    },
    i18n: { language: "en" },
  }),
}));
vi.mock("@tanstack/react-router", () => ({
  useParams: () => ({ guildId: "g1" }),
  Link: ({ to, search, children }: { to: string; search: { user: string }; children: React.ReactNode }) => (
    <a href={`${to}?user=${search.user}`}>{children}</a>
  ),
}));

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

import { ModerationPage } from "../../../../src/client/routes/guild/$guildId/moderation";

function makeCase(overrides: Partial<ModCase> = {}): ModCase {
  return {
    id: 1281,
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
    ...overrides,
  };
}

type Reply = { status: number; body: unknown };
const ok = (body: unknown): Reply => ({ status: 200, body });
const fail = (status: number): Reply => ({ status, body: { error: "raw server text" } });

const permissions = (granted: string[]) =>
  ok({ permissions: granted, effectivePermissions: granted, roles: [], isOwner: false });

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
    "GET /warnings": ok({ warnings: [], total: 3 }),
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

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retryDelay: 0 } } });
  return render(
    <QueryClientProvider client={client}>
      <ModerationPage />
    </QueryClientProvider>,
  );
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
    replies["DELETE /cases/1281"] = ok({ success: true });
    renderPage();
    const dialog = await openDelete();
    expect(dialog).toHaveTextContent("deleteDialog.title#1281");
    expect(dialog).toHaveTextContent("actions.kick");
    expect(dialog).toHaveTextContent("284719203847561200");
    expect(dialog).toHaveTextContent("Raid account");

    await userEvent.click(within(dialog).getByRole("button", { name: "deleteCase" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    expect(requests).toContain("DELETE /api/guilds/g1/cases/1281");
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
    replies["DELETE /cases/1281"] = fail(409);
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
    renderPage();
    expect(await screen.findByRole("switch", { name: "settings.dmOnPunishment" })).toBeChecked();
  });

  it("shows no invented values when access is refused", async () => {
    replies["GET /mod-settings"] = fail(403);
    renderPage();
    expect(await screen.findByText("settings.noAccess")).toBeInTheDocument();
    expect(screen.queryByRole("switch")).not.toBeInTheDocument();
  });

  it("offers a retry when settings fail to load", async () => {
    replies["GET /mod-settings"] = fail(500);
    renderPage();
    expect(await screen.findByText("settings.loadFailed")).toBeInTheDocument();
    expect(screen.queryByRole("switch")).not.toBeInTheDocument();
    replies["GET /mod-settings"] = ok({ guildId: "g1", dmOnPunishment: false, modLogChannelId: null });
    await userEvent.click(screen.getByRole("button", { name: "common:actions.retry" }));
    expect(await screen.findByRole("switch")).not.toBeChecked();
  });

  it("says so when a change is not saved", async () => {
    replies["PUT /mod-settings"] = fail(500);
    renderPage();
    const toggle = await screen.findByRole("switch");
    await userEvent.click(toggle);
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("toast.settingFailed"));
    expect(toggle).toBeChecked();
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
    expect(screen.queryByText("table.actions")).not.toBeInTheDocument();
  });
});

describe("ModerationPage member filter", () => {
  const caseRequests = () => requests.filter((r) => r.includes("/cases?"));
  async function openFilter() {
    await screen.findByText("#1281");
    await userEvent.click(screen.getByRole("button", { name: /^common:labels.member/ }));
    return screen.findByRole("textbox", { name: "common:form.search" });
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
    expect(link).toHaveAttribute("href", expect.stringContaining(`user=${TARGET}`));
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
    expect(screen.getByRole("button", { name: /filter.anyMember/ })).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("hides the warnings link from staff who cannot view warnings", async () => {
    replies["GET /my-permissions"] = permissions(["moderation.cases.*"]);
    renderPage();
    await userEvent.type(await openFilter(), `${TARGET}{Enter}`);
    await waitFor(() => expect(caseRequests().at(-1)).toContain(`userId=${TARGET}`));
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });
});
