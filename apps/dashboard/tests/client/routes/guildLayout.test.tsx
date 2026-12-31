// @vitest-environment jsdom
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";

vi.mock("@tanstack/react-router", () => ({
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
});
