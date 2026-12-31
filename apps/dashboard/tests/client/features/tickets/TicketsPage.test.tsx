// @vitest-environment jsdom
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";

vi.mock("react-i18next", () => {
  const t = (k: string, o?: Record<string, unknown>) => (o ? `${k}:${Object.values(o).join(",")}` : k);
  return { useTranslation: () => ({ t, i18n: { language: "en" } }) };
});
vi.mock("@tanstack/react-router", () => ({
  useBlocker: () => ({ status: "idle" }),
  useParams: () => ({ guildId: "g1" }),
  Link: ({ children }: { children: React.ReactNode }) => <a href="/member">{children}</a>,
}));
vi.mock("../../../../src/client/shared/hooks/useMembers", () => ({
  useMembersByIds: () => ({
    data: [
      { id: "u1", username: "ada", displayName: "Ada", avatar: null },
      { id: "m1", username: "dana", displayName: "Dana", avatar: null },
    ],
  }),
}));
vi.mock("../../../../src/client/shared/hooks/useChannels", () => ({
  useChannels: () => ({ data: [{ id: "c1", name: "ticket-0007", type: 0 }] }),
}));
vi.mock("../../../../src/client/shared/ui/discord-select", () => ({ DiscordSelect: () => null }));
vi.mock("../../../../src/client/shared/ui/discord-multi-select", () => ({
  DiscordMultiSelect: ({ onChange }: { onChange: (ids: string[]) => void }) => (
    <button type="button" onClick={() => onChange(["helper"])}>
      pick role
    </button>
  ),
}));

const mocks = vi.hoisted(() => ({ save: vi.fn(), close: vi.fn(), tickets: vi.fn(), can: vi.fn() }));
vi.mock("../../../../src/client/features/permissions/hooks/usePermissions", () => ({
  usePermissions: () => ({ can: mocks.can }),
}));
// One object, as React Query returns: the form follows it whenever it changes.
const settings = vi.hoisted(() => ({
  guildId: "g1",
  staffRoleIds: [],
  transcriptChannelId: null,
  maxOpenPerUser: 3,
  autoCloseHours: 0,
  namingFormat: "ticket-{number}",
  ticketCounter: 0,
}));
vi.mock("../../../../src/client/features/tickets/hooks/useTickets", () => {
  const idle = () => ({ mutate: vi.fn(), isPending: false });
  return {
    useTickets: mocks.tickets,
    useTicketPanels: () => ({ data: [], isLoading: false }),
    useTicketSettings: () => ({ data: settings, isLoading: false }),
    useCloseTicket: () => ({ mutate: mocks.close, isPending: false }),
    useCreateTicketPanel: idle,
    useDeleteTicketPanel: idle,
    useSendTicketPanel: idle,
    useUpdateTicketSettings: () => ({ mutate: mocks.save, isPending: false }),
  };
});

import { TicketsPage } from "../../../../src/client/routes/guild/$guildId/tickets";

const ticket = {
  id: 7,
  guildId: "g1",
  channelId: "c1",
  userId: "u1",
  categoryName: "report",
  panelId: 1,
  status: "claimed",
  claimedBy: "m1",
  closeReason: null,
  formResponses: { "What happened?": "Someone is spamming" },
  transcriptUrl: null,
  createdAt: "2026-12-30T10:00:00.000Z",
  closedAt: null,
};

beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  };
});
beforeEach(() => {
  vi.clearAllMocks();
  mocks.can.mockReturnValue(true);
  mocks.tickets.mockReturnValue({
    data: { tickets: [ticket], total: 1, counts: { total: 18, open: 4, claimed: 3 } },
    isLoading: false,
  });
});

const openSettings = () => {
  render(<TicketsPage />);
  fireEvent.mouseDown(screen.getByRole("tab", { name: "tabs.settings" }), { button: 0 });
};

describe("the ticket list", () => {
  it("names people and counts every ticket, not just the ones listed", () => {
    render(<TicketsPage />);
    expect(screen.getByText("Ada")).toBeInTheDocument();
    expect(screen.getByText("Dana")).toBeInTheDocument();
    for (const total of ["18", "4", "3"]) expect(screen.getByText(total)).toBeInTheDocument();
  });

  it("opens a ticket to its answers and its channel in Discord", () => {
    render(<TicketsPage />);
    fireEvent.click(screen.getByRole("button", { name: "details:7" }));
    const dialog = screen.getByRole("dialog", { name: "details:7" });
    for (const text of ["What happened?", "Someone is spamming", "#ticket-0007"]) {
      expect(within(dialog).getByText(text)).toBeInTheDocument();
    }
    expect(within(dialog).getByRole("link", { name: "common:actions.openInDiscord" })).toHaveAttribute(
      "href",
      "https://discord.com/channels/g1/c1",
    );
  });

  it("lets staff who may only read tickets open one, but not close it", () => {
    mocks.can.mockReturnValue(false);
    render(<TicketsPage />);
    fireEvent.click(screen.getByRole("button", { name: "details:7" }));
    expect(screen.getByRole("dialog", { name: "details:7" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^closeTitle/ })).not.toBeInTheDocument();
    // The one left closes the panel.
    expect(screen.getAllByRole("button", { name: "actions.close" })).toHaveLength(1);
  });

  it("says whose ticket is being closed and what happens to it", () => {
    render(<TicketsPage />);
    fireEvent.click(screen.getByRole("button", { name: "closeTitle:7" }));
    const dialog = screen.getByRole("dialog", { name: "closeTitle:7" });
    expect(dialog).toHaveTextContent("Ada");
    expect(dialog).toHaveTextContent("closeDesc");
    expect(mocks.close).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "actions.close" }));
    expect(mocks.close).toHaveBeenCalledWith(7, expect.anything());
  });
});

describe("the ticket settings", () => {
  it("saves every change together, and only when asked", () => {
    openSettings();
    const save = () => screen.getByRole("button", { name: "common:actions.save" });
    expect(screen.queryByRole("button", { name: "common:actions.save" })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "pick role" }));
    // Closing deletes channels, so "2" must never be saved on the way to "24".
    for (const value of ["2", "24"]) {
      fireEvent.change(screen.getByLabelText("settings.autoClose"), { target: { value } });
    }
    expect(mocks.save).not.toHaveBeenCalled();
    fireEvent.click(save());
    expect(mocks.save).toHaveBeenCalledTimes(1);
    expect(mocks.save.mock.calls[0][0]).toEqual({
      staffRoleIds: ["helper"],
      transcriptChannelId: null,
      maxOpenPerUser: 3,
      autoCloseHours: 24,
      namingFormat: "ticket-{number}",
    });
  });

  it("puts everything back when the changes are discarded", () => {
    openSettings();
    fireEvent.change(screen.getByLabelText("settings.autoClose"), { target: { value: "24" } });
    fireEvent.click(screen.getByRole("button", { name: "rules:editor.discardChanges" }));
    expect(screen.getByLabelText("settings.autoClose")).toHaveValue(0);
    expect(screen.queryByRole("button", { name: "common:actions.save" })).not.toBeInTheDocument();
    expect(mocks.save).not.toHaveBeenCalled();
  });

  it("does not send a value the server would refuse", () => {
    openSettings();
    fireEvent.change(screen.getByLabelText("settings.maxTicketsPerUser"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "common:actions.save" }));
    expect(mocks.save).not.toHaveBeenCalled();
  });
});
