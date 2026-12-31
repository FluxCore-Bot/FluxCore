// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: "en" } }),
}));
vi.mock("@tanstack/react-router", () => ({
  Link: ({ to, children }: { to: string; children: React.ReactNode }) => <a href={to}>{children}</a>,
  useMatchRoute: () => () => false,
}));
vi.mock("../../../../src/client/shared/components/LanguageSwitcher", () => ({
  LanguageSwitcher: () => null,
}));

import { Sidebar } from "../../../../src/client/shared/components/Sidebar";
import { createQueryClient } from "../../../../src/client/shared/lib/queryClient";
import { TooltipProvider } from "../../../../src/client/shared/ui/tooltip";

let permissions: { status: number; body: unknown };

beforeEach(() => {
  globalThis.ResizeObserver ??= class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (path: string) => {
      if (path.endsWith("/my-permissions")) {
        return new Response(JSON.stringify(permissions.body), { status: permissions.status });
      }
      const body =
        path === "/api/guilds" ? [{ id: "g1", name: "Northwind", icon: null, botPresent: true, access: "admin" }] : {};
      return new Response(JSON.stringify(body));
    }),
  );
});

function open() {
  const client = createQueryClient();
  client.setDefaultOptions({ queries: { ...client.getDefaultOptions().queries, retryDelay: 0 } });
  render(
    <QueryClientProvider client={client}>
      <TooltipProvider>
        <Sidebar guildId="g1" isOpen />
      </TooltipProvider>
    </QueryClientProvider>,
  );
}

const granted = (list: string[]) => ({
  status: 200,
  body: { permissions: list, effectivePermissions: list, roles: [], isOwner: false, requirePermissions: true },
});

describe("Sidebar", () => {
  it("names the server and makes no claim about the bot being online", async () => {
    permissions = granted(["*"]);
    open();
    expect(await screen.findByText("Northwind")).toBeInTheDocument();
    expect(screen.queryByText("status.online")).not.toBeInTheDocument();
  });

  it("lists only the pages you may open", async () => {
    permissions = granted(["moderation.warnings.view"]);
    open();
    expect(await screen.findByText("nav.warnings")).toBeInTheDocument();
    expect(screen.queryByText("nav.tickets")).not.toBeInTheDocument();
  });

  it("keeps every page reachable when permissions could not be checked", async () => {
    permissions = { status: 500, body: { error: "down" } };
    open();
    await waitFor(() => expect(screen.getByText("nav.tickets")).toBeInTheDocument());
  });

  it("lists no pages when access is refused", async () => {
    permissions = { status: 403, body: { error: "no" } };
    open();
    await screen.findByText("Northwind");
    expect(screen.queryByText("nav.tickets")).not.toBeInTheDocument();
  });
});
