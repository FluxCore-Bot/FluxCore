// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (k: string, o?: { max?: number; defaultValue?: string }) => (o?.max ? `${k}:${o.max}` : k),
    i18n: { language: "en" },
  }),
}));
const ADA = "284719203847561200";
vi.mock("@tanstack/react-router", () => ({
  useParams: () => ({ guildId: "g1", userId: "284719203847561200" }),
  useNavigate: () => vi.fn(),
}));
vi.mock("../../../src/client/shared/hooks/useMembers", () => ({
  useMembersByIds: () => ({
    data: [
      { id: "284719203847561200", username: "ada", displayName: "Ada", avatar: null },
      { id: "m1", username: "dana", displayName: "Dana", avatar: null },
    ],
  }),
  useMemberSearch: () => ({ data: [], isError: false, isFetching: false }),
}));
const useMemberHistory = vi.hoisted(() => vi.fn());
vi.mock("../../../src/client/features/members/hooks/useMemberHistory", () => ({ useMemberHistory }));

import { MemberPage } from "../../../src/client/routes/guild/$guildId/member";

const at = "2026-12-30T10:00:00.000Z";
const entry = { key: "case-1", kind: "cases", type: "kick", number: 12, moderatorId: "m1", reason: "Raid", at };

beforeEach(() => vi.resetAllMocks());

it("shows what happened, why, and who did it", () => {
  useMemberHistory.mockReturnValue({
    data: {
      entries: [entry, { key: "log-1", kind: "logs", type: "messageDelete", reason: "buy now", at }],
      totals: { cases: 1, warnings: 0, logs: 1, security: 0 },
    },
  });
  render(<MemberPage />);
  expect(screen.getAllByText("Ada").length).toBeGreaterThan(0);
  expect(screen.getByText(ADA)).toBeInTheDocument();
  for (const text of ["moderation:actions.kick", "#12", "Raid", "Dana", "logs:events.types.messageDelete", "buy now"]) {
    expect(screen.getByText(text)).toBeInTheDocument();
  }
  expect(screen.queryByText("history.hidden")).not.toBeInTheDocument();
});

it("admits what it leaves out, and shows a dash rather than zero for it", () => {
  useMemberHistory.mockReturnValue({
    data: { entries: [entry], totals: { cases: 80, warnings: null, logs: null, security: 0 } },
  });
  render(<MemberPage />);
  expect(screen.getByText("history.hidden")).toBeInTheDocument();
  expect(screen.getByText("history.latest:50")).toBeInTheDocument();
  expect(screen.getAllByText("\u2014")).toHaveLength(2);
});

it("says when there is nothing on record", () => {
  useMemberHistory.mockReturnValue({
    data: { entries: [], totals: { cases: 0, warnings: 0, logs: 0, security: 0 } },
  });
  render(<MemberPage />);
  expect(screen.getByText("history.nothing")).toBeInTheDocument();
});
