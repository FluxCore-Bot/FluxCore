// @vitest-environment jsdom
import { beforeEach, describe, it, expect, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

vi.mock("@tanstack/react-router", () => ({
  Link: ({ to, children }: { to: string; children: React.ReactNode }) => <a href={to}>{children}</a>,
  Outlet: () => <p>page</p>,
  useParams: () => ({ guildId: "g1" }),
  useLocation: () => ({ pathname: "/guild/g1/moderation" }),
}));
vi.mock("../../../src/client/shared/components/Sidebar", () => ({
  Sidebar: () => <nav>sidebar</nav>,
}));

vi.mock("../../../src/client/shared/hooks/useGuilds", () => ({
  useGuilds: () => ({ data: [{ id: "g1", name: "Northwind" }] }),
}));
vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (k: string) => k }) }));

const permissions = vi.hoisted((): { error: Error | null; refetch: () => void; isFetching: boolean } => ({
  error: null,
  refetch: vi.fn(),
  isFetching: false,
}));
vi.mock("../../../src/client/features/permissions/hooks/usePermissions", () => ({
  usePermissions: () => permissions,
}));
vi.mock("../../../src/client/shared/hooks/useBotInfo", () => ({
  useBotInfo: () => ({ data: { inviteUrl: "https://discord.com/invite?client_id=1" } }),
}));

import { ApiError } from "../../../src/client/shared/lib/client";
import { GuildLayout } from "../../../src/client/routes/guild/$guildId";

describe("GuildLayout", () => {
  it("names the page and server in the browser tab, and resets on leaving", () => {
    const view = render(<GuildLayout />);
    expect(document.title).toBe("nav.moderation \u00b7 Northwind");
    view.unmount();
    expect(document.title).toBe("brand.dashboard");
  });

  it("points the skip link past the sidebar, at the page itself", () => {
    render(<GuildLayout />);
    const main = screen.getByRole("main");
    expect(main).toHaveAttribute("id", "main-content");
    expect(main).toHaveTextContent("page");
    expect(main).not.toHaveTextContent("sidebar");
  });

  describe("when the server can't be opened", () => {
    beforeEach(() => {
      permissions.error = null;
    });

    it("offers to add FluxCore when it isn't in the server", () => {
      permissions.error = new ApiError(403, "raw", "errors:permissions.botNotInGuild");
      render(<GuildLayout />);
      expect(screen.getByText("server.noBot")).toBeInTheDocument();
      expect(screen.getByRole("link", { name: "guilds:addBot" })).toHaveAttribute(
        "href",
        expect.stringContaining("guild_id=g1"),
      );
      expect(screen.getByRole("link", { name: "sidebar.backToServers" })).toHaveAttribute("href", "/");
      expect(screen.queryByText("page")).not.toBeInTheDocument();
    });

    it("says so when you have no access, without offering to add the bot", () => {
      permissions.error = new ApiError(403, "raw", "errors:permissions.noGuildPermission");
      render(<GuildLayout />);
      expect(screen.getByText("server.noAccess")).toBeInTheDocument();
      expect(screen.queryByRole("link", { name: "guilds:addBot" })).not.toBeInTheDocument();
    });

    it("keeps the page and offers Retry when permissions could not be checked", () => {
      permissions.error = new ApiError(500, "raw");
      render(<GuildLayout />);
      expect(screen.getByText("page")).toBeInTheDocument();
      expect(screen.getByText("sidebar")).toBeInTheDocument();
      expect(screen.getByRole("alert")).toHaveTextContent("server.permissionsFailed");
      fireEvent.click(screen.getByRole("button", { name: "actions.retry" }));
      expect(permissions.refetch).toHaveBeenCalled();
    });
  });
});
