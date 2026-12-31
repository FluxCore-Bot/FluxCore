// @vitest-environment jsdom
import { beforeAll, beforeEach, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock("@tanstack/react-router", () => ({ useParams: () => ({ guildId: "g1" }) }));
vi.mock("../../../../src/client/shared/ui/discord-select", () => ({ DiscordSelect: () => null }));
vi.mock("../../../../src/client/shared/ui/discord-multi-select", () => ({ DiscordMultiSelect: () => null }));

const save = vi.hoisted(() => vi.fn());
// One object, as React Query returns: the page syncs its form whenever it changes.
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
    useTickets: () => ({ data: { tickets: [], total: 0 }, isLoading: false }),
    useTicketPanels: () => ({ data: [], isLoading: false }),
    useTicketSettings: () => ({ data: settings, isLoading: false }),
    useCloseTicket: idle,
    useCreateTicketPanel: idle,
    useDeleteTicketPanel: idle,
    useSendTicketPanel: idle,
    useUpdateTicketSettings: () => ({ mutate: save, isPending: false }),
  };
});

import { TicketsPage } from "../../../../src/client/routes/guild/$guildId/tickets";

beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  };
});
beforeEach(() => save.mockReset());

it("saves the auto-close time once, when the field is left", () => {
  render(<TicketsPage />);
  fireEvent.mouseDown(screen.getByRole("tab", { name: "tabs.settings" }), { button: 0 });
  const box = screen.getByLabelText("settings.autoClose");

  // Closing a ticket deletes its channel, so "2" must never be saved on the way to "24".
  fireEvent.change(box, { target: { value: "2" } });
  fireEvent.change(box, { target: { value: "24" } });
  expect(save).not.toHaveBeenCalled();
  fireEvent.blur(box);
  expect(save.mock.calls.map(([data]) => data)).toEqual([{ autoCloseHours: 24 }]);
});

it("does not save when nothing changed", () => {
  render(<TicketsPage />);
  fireEvent.mouseDown(screen.getByRole("tab", { name: "tabs.settings" }), { button: 0 });
  fireEvent.blur(screen.getByLabelText("settings.autoClose"));
  expect(save).not.toHaveBeenCalled();
});
