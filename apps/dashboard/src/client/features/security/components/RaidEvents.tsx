import { useState } from "react";
import { useTranslation } from "react-i18next";
import { DetailPanel, Fact, Facts, FullText } from "../../../shared/components/DetailPanel";
import { EmptyState } from "../../../shared/components/EmptyState";
import { ListRow, ListTable, OpenButton } from "../../../shared/components/ListTable";
import { LoadError } from "../../../shared/components/LoadError";
import { MemberName } from "../../../shared/components/MemberName";
import { Pagination } from "../../../shared/components/Pagination";
import { usePeople } from "../../../shared/hooks/usePeople";
import { formatDateTime } from "../../../shared/lib/format";
import { Badge, type BadgeProps } from "../../../shared/ui/badge";
import { TableSkeleton } from "../../../shared/ui/skeletons";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "../../../shared/ui/table";
import { useRaidEvents, type RaidEventData } from "../hooks/useAntiRaid";

const PAGE_SIZE = 20;

const TYPE_BADGES: Record<string, BadgeProps["variant"]> = {
  join_spike: "destructive",
  nuke_attempt: "destructive",
  account_age: "warning",
  lockdown: "default",
};

const membersOf = ({ details }: RaidEventData) =>
  [...(details.userIds ?? []), details.executorId].filter((id): id is string => Boolean(id));

export function RaidEvents({ guildId }: { guildId: string }) {
  const { t } = useTranslation(["security", "common", "logs"]);
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState<number>();
  const { data, isLoading, error, refetch } = useRaidEvents(guildId, page);
  const events = data?.events ?? [];
  const people = usePeople(guildId, events.flatMap(membersOf));

  const typeName = (event: RaidEventData) =>
    t(`raidEventTypes.${event.eventType}`, { defaultValue: event.eventType });
  const typeBadge = (event: RaidEventData) => (
    <Badge variant={TYPE_BADGES[event.eventType] ?? "secondary"}>{typeName(event)}</Badge>
  );
  const action = ({ details }: RaidEventData) =>
    details.action && t(`joinRate.actions.${details.action}`, { defaultValue: details.action });
  const summary = (event: RaidEventData) =>
    [
      event.details.ageDays !== undefined && t("events.accountAgeLabel", { days: event.details.ageDays }),
      event.details.reason,
    ]
      .filter(Boolean)
      .join(" \u00b7 ");

  if (isLoading) return <TableSkeleton columns={5} />;
  if (!data) return <LoadError error={error} onRetry={() => void refetch()} />;
  if (events.length === 0) return <EmptyState icon="shield" title={t("events.empty")} />;

  return (
    <div className="space-y-4">
      <ListTable>
        <TableHeader>
          <TableRow>
            <TableHead>{t("events.table.type")}</TableHead>
            <TableHead>{t("common:labels.member")}</TableHead>
            <TableHead className="hidden md:table-cell">{t("events.table.action")}</TableHead>
            <TableHead className="hidden lg:table-cell">{t("events.table.description")}</TableHead>
            <TableHead className="hidden md:table-cell">{t("events.table.time")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {events.map((event) => {
            const [first, ...others] = membersOf(event);
            return (
              <ListRow key={event.id} open={event.id === openId} onOpen={() => setOpenId(event.id)}>
                <TableCell>
                  <OpenButton open={event.id === openId} onOpen={() => setOpenId(event.id)} className="font-body">
                    {typeBadge(event)}
                  </OpenButton>
                </TableCell>
                <TableCell>
                  <span className="flex items-center gap-2">
                    {first ? <MemberName guildId={guildId} id={first} people={people} /> : "\u2014"}
                    {others.length > 0 && <span className="text-text-muted">+{others.length}</span>}
                  </span>
                </TableCell>
                <TableCell className="hidden md:table-cell">
                  {action(event) ?? "\u2014"}
                  {event.details.failed && (
                    <span className="block text-xs text-danger">{t("logs:activity.table.failed")}</span>
                  )}
                </TableCell>
                <TableCell className="hidden w-full min-w-40 text-text-muted lg:table-cell">
                  <p dir="auto" className="line-clamp-2 wrap-break-word">
                    {summary(event) || "\u2014"}
                  </p>
                </TableCell>
                <TableCell className="hidden whitespace-nowrap text-text-muted md:table-cell">
                  {formatDateTime(event.triggeredAt)}
                </TableCell>
              </ListRow>
            );
          })}
        </TableBody>
      </ListTable>

      <Pagination page={page} totalPages={Math.ceil(data.total / PAGE_SIZE)} onPage={setPage} />

      <DetailPanel
        item={events.find((event) => event.id === openId)}
        items={events}
        onOpen={(event) => setOpenId(event.id)}
        onClose={() => setOpenId(undefined)}
        title={typeName}
      >
        {(event) => (
          <>
            {event.details.failed && <p className="text-danger">{t("events.failed")}</p>}
            <Facts>
              {membersOf(event).length > 0 && (
                <Fact label={t("common:labels.member")}>
                  <ul className="space-y-2">
                    {membersOf(event).map((id) => (
                      <li key={id}>
                        <MemberName guildId={guildId} id={id} people={people} showId />
                      </li>
                    ))}
                  </ul>
                </Fact>
              )}
              {action(event) && <Fact label={t("events.table.action")}>{action(event)}</Fact>}
              {summary(event) && (
                <Fact label={t("events.table.description")}>
                  <FullText>{summary(event)}</FullText>
                </Fact>
              )}
              <Fact label={t("events.table.time")}>{formatDateTime(event.triggeredAt)}</Fact>
            </Facts>
          </>
        )}
      </DetailPanel>
    </div>
  );
}
