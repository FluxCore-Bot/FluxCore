// @vitest-environment jsdom
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";

const search = vi.hoisted((): { user?: string } => ({}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (k: string, o?: Record<string, unknown>) => (o ? `${k}:${Object.values(o).join(",")}` : k),
    i18n: { language: "en" },
  }),
}));
vi.mock("@tanstack/react-router", () => ({
  useParams: () => ({ guildId: "g1" }),
  useSearch: () => search,
  Link: ({ params, children, ...rest }: { params: { userId: string }; children: React.ReactNode }) => (
    <a href={`/members/${params.userId}`} aria-label={(rest as { "aria-label"?: string })["aria-label"]}>
      {children}
    </a>
  ),
}));

const ADA = "284719203847561200";
const mocks = vi.hoisted(() => ({
  useWarnings: vi.fn(),
  removeOne: vi.fn(),
  removeAll: vi.fn(),
  can: vi.fn(),
}));
vi.mock("../../../../src/client/features/permissions/hooks/usePermissions", () => ({
  usePermissions: () => ({ can: mocks.can }),
}));
vi.mock("../../../../src/client/shared/hooks/useMembers", () => ({
  useMembersByIds: (_guild: string, ids: string[]) => ({
    data: ids.includes("284719203847561200")
      ? [{ id: "284719203847561200", username: "ada", displayName: "Ada", avatar: null }]
      : [],
  }),
  useMemberSearch: () => ({ data: [], isError: false, isFetching: false }),
}));
vi.mock("../../../../src/client/features/warnings/hooks/useWarnings", () => {
  const idle = () => ({ mutate: vi.fn(), isPending: false });
  return {
    useWarnings: mocks.useWarnings,
    useDeleteWarning: () => ({ mutate: mocks.removeOne, isPending: false }),
    useClearUserWarnings: () => ({ mutate: mocks.removeAll, isPending: false }),
    useWarnPunishments: () => ({ data: [], isLoading: false }),
    useAddPunishment: idle,
    useRemovePunishment: idle,
    useWarnSettings: () => ({ data: undefined, isLoading: false }),
    useUpdateWarnSettings: idle,
  };
});

import { WarningsPage } from "../../../../src/client/routes/guild/$guildId/warnings";

const warning = {
  id: 7,
  guildId: "g1",
  userId: ADA,
  moderatorId: "193847562019384700",
  reason: "Spamming invite links",
  createdAt: "2026-12-30T10:00:00.000Z",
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
  search.user = ADA;
  mocks.can.mockReturnValue(true);
  mocks.useWarnings.mockReturnValue({
    data: { warnings: [warning], total: 12, serverTotal: 34 },
    isLoading: false,
  });
});

describe("WarningsPage", () => {
  it("opens filtered to the member in the link, and names them", () => {
    render(<WarningsPage />);
    expect(mocks.useWarnings).toHaveBeenCalledWith("g1", expect.objectContaining({ userId: ADA }));
    expect(screen.getByRole("button", { name: "table.user: Ada" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "history.showFor:Ada" })).toHaveAttribute(
      "href",
      `/members/${ADA}`,
    );
  });

  it("keeps the server's total while the list is filtered", () => {
    render(<WarningsPage />);
    expect(screen.getByText("34")).toBeInTheDocument();
  });

  it("deletes everything only after a confirmation that names the member and count", () => {
    render(<WarningsPage />);
    fireEvent.click(screen.getByRole("button", { name: "deleteAll:12" }));
    expect(mocks.removeAll).not.toHaveBeenCalled();

    const dialog = screen.getByRole("dialog", { name: "deleteAllTitle:12,Ada" });
    fireEvent.click(within(dialog).getByRole("button", { name: "deleteAll:12" }));
    expect(mocks.removeAll).toHaveBeenCalledWith(ADA, expect.anything());
  });

  it("asks before deleting one, and says whose it is and why it was given", () => {
    render(<WarningsPage />);
    fireEvent.click(screen.getByRole("button", { name: "common:actions.delete #7" }));
    const dialog = screen.getByRole("dialog", { name: "deleteTitle:7" });
    expect(dialog).toHaveTextContent("Ada: Spamming invite links");
    expect(mocks.removeOne).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "common:actions.delete" }));
    expect(mocks.removeOne).toHaveBeenCalledWith(7, expect.anything());
  });

  it("opens a warning to its full reason beside the list", () => {
    render(<WarningsPage />);
    fireEvent.click(screen.getByRole("button", { name: "details:7" }));
    const panel = screen.getByRole("dialog", { name: "details:7" });
    expect(panel).toHaveTextContent("Spamming invite links");
    expect(within(panel).getByRole("button", { name: "common:actions.delete" })).toBeInTheDocument();
  });

  it("offers no deleting to staff who may not", () => {
    mocks.can.mockReturnValue(false);
    render(<WarningsPage />);
    expect(screen.queryByRole("button", { name: /delete/i })).not.toBeInTheDocument();
  });
});
