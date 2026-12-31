// @vitest-environment jsdom
import { describe, it, expect, vi, beforeAll } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { LogFilters } from "../../../../src/client/features/logging/hooks/useLogging";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (k: string, o?: Record<string, unknown>) =>
      o ? `${k}:${JSON.stringify(o)}` : k,
  }),
}));

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children }: { children: React.ReactNode }) => <a href="/">{children}</a>,
  useParams: () => ({ guildId: "g1" }),
}));

vi.mock("../../../../src/client/shared/hooks/useMembers", () => ({
  useMembersByIds: () => ({ data: [{ id: "u1", username: "ada", displayName: "Ada", avatar: null }] }),
  useMemberSearch: () => ({ data: [], isError: false, isFetching: false }),
}));
vi.mock("../../../../src/client/shared/hooks/useChannels", () => ({
  useChannels: () => ({ data: [{ id: "c1", name: "general", type: 0 }] }),
}));
vi.mock("../../../../src/client/shared/hooks/useRoles", () => ({
  useRoles: () => ({ data: [{ id: "r1", name: "Helper" }] }),
}));

const capturedFilters: LogFilters[] = [];
vi.mock("../../../../src/client/features/logging/hooks/useLogging", () => ({
  useLogEntries: (_guildId: string, filters: LogFilters) => {
    capturedFilters.push(filters);
    return {
      data: {
        entries: [
          {
            id: "e1",
            category: "member",
            eventType: "memberJoin",
            targetId: "u1",
            executorId: null,
            content: {},
            createdAt: new Date(0).toISOString(),
          },
          {
            id: "e2",
            category: "message",
            eventType: "messageUpdate",
            targetId: "u1",
            executorId: null,
            content: { channelId: "c1", before: "helo", after: "hello" },
            createdAt: new Date(0).toISOString(),
          },
          {
            id: "e3",
            category: "member",
            eventType: "memberRoleChange",
            targetId: "u1",
            executorId: null,
            content: { addedRoles: ["r1", "gone"], removedRoles: [] },
            createdAt: new Date(0).toISOString(),
          },
        ],
        total: 3,
        page: 1,
        limit: 25,
      },
      isLoading: false,
    };
  },
}));

import { EventLogBrowser } from "../../../../src/client/features/logging/components/EventLogBrowser";

// Radix select needs these APIs, which jsdom lacks.
class ResizeObserverStub implements ResizeObserver {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

beforeAll(() => {
  globalThis.ResizeObserver ??= ResizeObserverStub;
  Element.prototype.scrollIntoView ??= function scrollIntoView(): void {};
  Element.prototype.hasPointerCapture ??= function hasPointerCapture(): boolean {
    return false;
  };
  Element.prototype.releasePointerCapture ??=
    function releasePointerCapture(): void {};
});

describe("EventLogBrowser", () => {
  it("renders the browser and its category filter without throwing", () => {
    render(<EventLogBrowser />);
    expect(screen.getByText("events.title")).toBeInTheDocument();
    expect(screen.getByText(/^events\.types\.memberJoin/)).toBeInTheDocument();
  });

  it("shows who it happened to and what was said or changed", () => {
    render(<EventLogBrowser />);
    expect(screen.getAllByText("Ada")).toHaveLength(3);
    for (const text of ["#general", "helo", "hello", "Helper, gone"]) {
      expect(screen.getByText(text)).toBeInTheDocument();
    }
  });

  it("opens an event beside the list", async () => {
    render(<EventLogBrowser />);
    await userEvent.click(screen.getByRole("button", { name: /^events\.types\.messageUpdate/ }));
    const panel = screen.getByRole("dialog", { name: /^events\.types\.messageUpdate/ });
    for (const text of ["#general", "helo", "hello"]) expect(within(panel).getByText(text)).toBeInTheDocument();
  });

  it("sends no category param while the all-categories option is selected", async () => {
    const user = userEvent.setup();
    capturedFilters.length = 0;
    render(<EventLogBrowser />);

    await user.click(screen.getByRole("combobox"));
    await user.click(
      await screen.findByRole("option", { name: "events.filter.allCategories" }),
    );

    expect(capturedFilters.at(-1)?.category).toBeUndefined();
  });
});
