// @vitest-environment jsdom
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";

vi.mock("@tanstack/react-router", () => ({
  Outlet: () => <p>page</p>,
  useParams: () => ({ guildId: "g1" }),
  useLocation: () => ({ pathname: "/" }),
}));
vi.mock("../../../src/client/shared/components/Sidebar", () => ({
  Sidebar: () => <nav>sidebar</nav>,
}));

import { GuildLayout } from "../../../src/client/routes/guild/$guildId";

describe("GuildLayout", () => {
  it("points the skip link past the sidebar, at the page itself", () => {
    render(<GuildLayout />);
    const main = screen.getByRole("main");
    expect(main).toHaveAttribute("id", "main-content");
    expect(main).toHaveTextContent("page");
    expect(main).not.toHaveTextContent("sidebar");
  });
});
