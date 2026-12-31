import { useNavigate, useParams } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import {
  useMemberHistory,
  type MemberHistoryEntry,
} from "../../../features/members/hooks/useMemberHistory";
import { ACTION_BADGES } from "../../../features/moderation/components/CaseRow";
import { MemberFilter } from "../../../features/moderation/components/MemberFilter";
import { DiscordUser } from "../../../shared/components/DiscordUser";
import { EmptyState } from "../../../shared/components/EmptyState";
import { PageHeader } from "../../../shared/components/PageHeader";
import { StatLine } from "../../../shared/components/StatLine";
import { usePeople } from "../../../shared/hooks/usePeople";
import { Badge, type BadgeProps } from "../../../shared/ui/badge";
import { PageSkeleton } from "../../../shared/ui/skeletons";
import { formatDateTime } from "../../../shared/lib/format";

/** Must match HISTORY_LIMIT in packages/systems/src/moderation/history.ts. */
const LIMIT = 50;

const KINDS = [
  { kind: "cases", label: "nav.moderation" },
  { kind: "warnings", label: "nav.warnings" },
  { kind: "logs", label: "nav.logs" },
  { kind: "security", label: "nav.security" },
] as const;

const BADGES: Record<Exclude<MemberHistoryEntry["kind"], "cases">, BadgeProps["variant"]> = {
  warnings: "warning",
  logs: "secondary",
  security: "outline",
};

/** Everything on record about one member, whichever page it came from. */
export function MemberPage() {
  const { t } = useTranslation(["common", "moderation", "security", "logs"]);
  const { guildId, userId } = useParams({ from: "/guild/$guildId/members/$userId" });
  const navigate = useNavigate();
  const { data, isLoading } = useMemberHistory(guildId, userId);
  const people = usePeople(guildId, [userId, ...(data?.entries ?? []).map((e) => e.moderatorId)]);

  if (isLoading || !data) return <PageSkeleton tabs={false} content="table" />;

  const typeLabel = ({ kind, type }: MemberHistoryEntry) => {
    const texts = { logs: "logs:events.types", security: "security:raidEventTypes" };
    const group = kind === "logs" || kind === "security" ? texts[kind] : "moderation:actions";
    return t(`${group}.${type}`, { defaultValue: type });
  };
  const totals = Object.values(data.totals);

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("history.title")}
        actions={
          <MemberFilter
            guildId={guildId}
            label={t("moderation:table.target")}
            anyLabel={t("moderation:filter.anyMember")}
            value={userId}
            onChange={(id) =>
              void navigate(
                id
                  ? { to: "/guild/$guildId/members/$userId", params: { guildId, userId: id } }
                  : { to: "/guild/$guildId/moderation", params: { guildId } },
              )
            }
          />
        }
      />

      <DiscordUser id={userId} user={people.get(userId)} showId />

      <StatLine stats={KINDS.map(({ kind, label }) => ({ label: t(label), value: data.totals[kind] ?? "\u2014" }))} />

      {totals.includes(null) && <p className="text-sm text-text-muted">{t("history.hidden")}</p>}

      {data.entries.length === 0 ? (
        <EmptyState icon="description" title={t("history.nothing")} />
      ) : (
        <section aria-label={t("history.title")} className="space-y-4">
          {totals.some((total) => total !== null && total > LIMIT) && (
            <p className="text-sm text-text-muted">{t("history.latest", { max: LIMIT })}</p>
          )}
          <ol className="divide-y divide-border rounded-lg bg-surface-low glass-edge">
            {data.entries.map((entry) => (
              <li key={entry.key} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-start sm:gap-4">
                <div className="flex shrink-0 items-center gap-2 sm:w-56">
                  <Badge
                    variant={
                      entry.kind === "cases"
                        ? (ACTION_BADGES[entry.type] ?? "secondary")
                        : BADGES[entry.kind]
                    }
                  >
                    {typeLabel(entry)}
                  </Badge>
                  {entry.number !== undefined && (
                    <span className="font-mono text-xs text-text-muted">#{entry.number}</span>
                  )}
                </div>
                <div className="min-w-0 flex-1 space-y-1 text-sm">
                  {entry.reason && (
                    <p dir="auto" className="whitespace-pre-wrap wrap-break-word">
                      {entry.reason}
                    </p>
                  )}
                  {entry.moderatorId && (
                    <p className="text-text-muted">
                      {t("moderation:table.moderator")}:{" "}
                      <bdi>{people.get(entry.moderatorId)?.displayName ?? entry.moderatorId}</bdi>
                    </p>
                  )}
                </div>
                <time dateTime={entry.at} className="shrink-0 text-xs text-text-muted">
                  {formatDateTime(entry.at)}
                </time>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
