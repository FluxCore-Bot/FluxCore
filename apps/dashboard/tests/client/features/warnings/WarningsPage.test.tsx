// @vitest-environment jsdom
import { describe, it, expect, vi, beforeAll } from "vitest";
import { render, screen } from "@testing-library/react";

const search = vi.hoisted((): { user?: string } => ({}));
vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock("@tanstack/react-router", () => ({
  useParams: () => ({ guildId: "g1" }),
  useSearch: () => search,
}));

const useWarnings = vi.hoisted(() => vi.fn());
vi.mock("../../../../src/client/features/warnings/hooks/useWarnings", () => {
  const idle = () => ({ mutate: vi.fn(), isPending: false });
  return {
    useWarnings: (...args: unknown[]) => {
      useWarnings(...args);
      return { data: { warnings: [], total: 0 }, isLoading: false };
    },
    useDeleteWarning: idle,
    useClearUserWarnings: idle,
    useWarnPunishments: () => ({ data: [], isLoading: false }),
    useAddPunishment: idle,
    useRemovePunishment: idle,
    useWarnSettings: () => ({ data: undefined, isLoading: false }),
    useUpdateWarnSettings: idle,
  };
});

vi.mock("../../../../src/client/shared/components/LoadError", () => ({ LoadError: () => null }));

import { WarningsPage } from "../../../../src/client/routes/guild/$guildId/warnings";

beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  };
});

describe("WarningsPage", () => {
  it("opens filtered to the member in the link", () => {
    search.user = "284719203847561200";
    render(<WarningsPage />);
    expect(screen.getByDisplayValue("284719203847561200")).toBeInTheDocument();
    expect(useWarnings).toHaveBeenCalledWith(
      "g1",
      expect.objectContaining({ userId: "284719203847561200" }),
    );
  });
});
