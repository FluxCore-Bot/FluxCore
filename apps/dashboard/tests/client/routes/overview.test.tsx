// @vitest-environment jsdom
import { beforeAll, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";

vi.mock("react-i18next", () => {
  const t = (k: string) => k;
  return { useTranslation: () => ({ t, i18n: { language: "en" } }) };
});
vi.mock("@tanstack/react-router", () => ({
  useParams: () => ({ guildId: "g1" }),
  Link: ({ to, children }: { to: string; children: React.ReactNode }) => <a href={to}>{children}</a>,
}));

import { createQueryClient } from "../../../src/client/shared/lib/queryClient";
import { TooltipProvider } from "../../../src/client/shared/ui/tooltip";
import { OverviewPage } from "../../../src/client/routes/guild/$guildId/overview";

const none = {
  openTickets: null, pendingSuggestions: null, recentCases: null, recentWarnings: null, securityEvents: null,
  failedRules: null, lockdownActive: null,
};
const requests: string[] = [];

beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  };
});

function open(overview: Record<string, number | boolean | null>, permissions: string[]) {
  requests.length = 0;
  vi.stubGlobal("fetch", async (url: string) => {
    requests.push(url);
    return new Response(
      JSON.stringify(
        url.endsWith("/my-permissions")
          ? { permissions, effectivePermissions: [], roles: [], isOwner: false, requirePermissions: true }
          : overview,
      ),
    );
  });
  render(
    <QueryClientProvider client={createQueryClient()}>
      <TooltipProvider>
        <OverviewPage />
      </TooltipProvider>
    </QueryClientProvider>,
  );
}

it("leads moderators to what needs them, and asks for nothing they may not see", async () => {
  open({ ...none, openTickets: 7, recentCases: 0, lockdownActive: true }, ["moderation.*", "tickets.list.view"]);
  const list = await screen.findByRole("region", { name: "attention.title" });
  const tickets = within(list).getByRole("link", { name: /attention\.openTickets/ });
  expect(tickets).toHaveTextContent("7");
  expect(tickets).toHaveAttribute("href", "/guild/$guildId/tickets");
  expect(within(list).getByRole("link", { name: /attention\.recentCases/ })).toHaveTextContent("0");
  expect(within(list).queryByText("attention.recentWarnings")).not.toBeInTheDocument();
  expect(within(list).getByRole("link", { name: "security:lockdown.active" })).toBeInTheDocument();
  expect(requests.some((url) => url.includes("/analytics"))).toBe(false);
});

it("says so when someone may see none of it", async () => {
  open(none, []);
  expect(await screen.findByText("overview:access.empty")).toBeInTheDocument();
  expect(screen.queryByText("attention.title")).not.toBeInTheDocument();
});
