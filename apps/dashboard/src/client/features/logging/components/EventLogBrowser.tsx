import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useParams } from "@tanstack/react-router";
import { useLogEntries, type LogFilters } from "../hooks/useLogging";
import { CATEGORY_ICONS } from "./EventLogConfig";
import { MemberFilter } from "../../moderation/components/MemberFilter";
import { MemberName } from "../../../shared/components/MemberName";
import { useChannels } from "../../../shared/hooks/useChannels";
import { usePeople } from "../../../shared/hooks/usePeople";
import { useRoles } from "../../../shared/hooks/useRoles";
import type { LogEntryItem } from "../../../shared/lib/schemas";
import { LogDetails } from "./LogDetails";
import { LoadError } from "../../../shared/components/LoadError";
import { DetailPanel, Fact, Facts } from "../../../shared/components/DetailPanel";
import { ListRow, ListTable, OpenButton } from "../../../shared/components/ListTable";
import { Pagination } from "../../../shared/components/Pagination";
import { Icon } from "../../../shared/components/Icon";
import { Badge } from "../../../shared/ui/badge";
import { EmptyState } from "../../../shared/components/EmptyState";
import { TableSkeleton } from "../../../shared/ui/skeletons";
import { TableHeader, TableBody, TableRow, TableHead, TableCell } from "../../../shared/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../../shared/ui/select";
import { formatDateTime, formatNumber } from "../../../shared/lib/format";

const PAGE_SIZE = 25;

// Radix Select forbids an empty-string item value, so "all" is the sentinel for
// "no category filter" — matching the convention used by the other filter pages.
const ALL_CATEGORIES = "all";

const CATEGORY_VALUES = [
  ALL_CATEGORIES,
  "message",
  "member",
  "voice",
  "channel",
  "role",
  "server",
  "moderation",
];

/** Categories whose events happen to a person; the rest are about channels and roles. */
const PEOPLE = new Set(["message", "member", "voice", "moderation"]);

const CATEGORY_COLORS: Record<string, string> = {
  message: "text-blue-400",
  member: "text-accent",
  voice: "text-purple-400",
  channel: "text-warning",
  role: "text-warning",
  server: "text-warning",
  moderation: "text-danger",
};

export function EventLogBrowser() {
  const { t } = useTranslation(["logs", "common", "moderation"]);
  const { guildId } = useParams({ from: "/guild/$guildId" });
  const [category, setCategory] = useState(ALL_CATEGORIES);
  const [targetId, setTargetId] = useState("");
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState<LogEntryItem["id"]>();

  const filters: LogFilters = {
    page,
    limit: PAGE_SIZE,
  };
  if (category !== ALL_CATEGORIES) filters.category = category;
  if (targetId) filters.targetId = targetId;

  const { data, isLoading, error, refetch, isFetching } = useLogEntries(guildId, filters);

  const people = usePeople(
    guildId,
    (data?.entries ?? []).flatMap((e) => [PEOPLE.has(e.category) ? e.targetId : null, e.executorId]),
  );
  const { data: channels } = useChannels(guildId);
  const { data: roles } = useRoles(guildId);

  /** Who or what an event is about, by the name staff know. */
  const target = ({ category, targetId: id }: LogEntryItem) => {
    if (!id) return "\u2014";
    if (PEOPLE.has(category)) return <MemberName guildId={guildId} id={id} people={people} />;
    const channel = channels?.find((c) => c.id === id);
    const name = channel ? `#${channel.name}` : roles?.find((r) => r.id === id)?.name;
    return name ? <bdi>{name}</bdi> : <span className="font-mono text-xs">{id}</span>;
  };

  const totalPages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;

  const typeLabel = (type: string) => t(`events.types.${type}`, { defaultValue: type });
  const categoryBadge = (entry: LogEntryItem) => (
    <Badge variant="secondary" className={`gap-1 ${CATEGORY_COLORS[entry.category] ?? ""}`}>
      <Icon name={CATEGORY_ICONS[entry.category] ?? "circle"} size={12} />
      {t(`events.categories.${entry.category}`, { defaultValue: entry.category })}
    </Badge>
  );
  const executor = (entry: LogEntryItem) =>
    entry.executorId ? (
      <MemberName guildId={guildId} id={entry.executorId} people={people} />
    ) : (
      <span className="text-text-muted">{"\u2014"}</span>
    );

  return (
    <div className="space-y-4">
      <h2 className="sr-only">{t("events.title")}</h2>

      <div className="flex flex-wrap items-center gap-3">
        <Select
          value={category}
          onValueChange={(v) => {
            setCategory(v);
            setPage(1);
          }}
        >
          <SelectTrigger className="w-full pointer-coarse:h-11 sm:w-44" aria-label={t("events.table.category")}>
            <SelectValue placeholder={t("events.filter.allCategories")} />
          </SelectTrigger>
          <SelectContent>
            {CATEGORY_VALUES.map((val) => (
              <SelectItem key={val} value={val}>
                {val === ALL_CATEGORIES
                  ? t("events.filter.allCategories")
                  : t(`events.categories.${val}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <MemberFilter
          guildId={guildId}
          label={t("events.table.target")}
          anyLabel={t("moderation:filter.anyMember")}
          value={targetId}
          onChange={(id) => {
            setTargetId(id);
            setPage(1);
          }}
        />
        {data && (
          <p className="ms-auto text-sm text-text-muted">
            {t("events.filter.entries", { count: formatNumber(data.total) })}
          </p>
        )}
      </div>

      {isLoading ? (
        <TableSkeleton rows={8} />
      ) : !data ? (
        <LoadError error={error} onRetry={() => void refetch()} isRetrying={isFetching} />
      ) : data.entries.length === 0 ? (
        <EmptyState
          icon="shield"
          title={t("events.empty.title")}
          description={t("events.empty.description")}
        />
      ) : (
        <ListTable>
          <TableHeader>
            <TableRow>
              <TableHead>{t("events.table.event")}</TableHead>
              <TableHead className="hidden md:table-cell">{t("events.table.category")}</TableHead>
              <TableHead>{t("events.table.target")}</TableHead>
              <TableHead className="hidden lg:table-cell">{t("events.table.details")}</TableHead>
              <TableHead className="hidden md:table-cell">{t("events.table.executor")}</TableHead>
              <TableHead className="hidden md:table-cell">{t("events.table.timestamp")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.entries.map((entry) => (
              <ListRow key={entry.id} open={entry.id === openId} onOpen={() => setOpenId(entry.id)}>
                <TableCell className="md:min-w-44">
                  <OpenButton
                    open={entry.id === openId}
                    onOpen={() => setOpenId(entry.id)}
                    className="h-auto py-1.5 font-body text-sm whitespace-normal text-text"
                  >
                    {typeLabel(entry.eventType)}
                  </OpenButton>
                </TableCell>
                <TableCell className="hidden md:table-cell">{categoryBadge(entry)}</TableCell>
                <TableCell>{target(entry)}</TableCell>
                <TableCell className="hidden w-full min-w-48 lg:table-cell">
                  <LogDetails guildId={guildId} entry={entry} />
                </TableCell>
                <TableCell className="hidden md:table-cell">{executor(entry)}</TableCell>
                <TableCell className="hidden whitespace-nowrap text-text-muted md:table-cell">
                  {formatDateTime(entry.createdAt)}
                </TableCell>
              </ListRow>
            ))}
          </TableBody>
        </ListTable>
      )}

      <Pagination page={page} totalPages={totalPages} onPage={setPage} />

      <DetailPanel
        item={data?.entries.find((entry) => entry.id === openId)}
        items={data?.entries ?? []}
        onOpen={(entry) => setOpenId(entry.id)}
        onClose={() => setOpenId(undefined)}
        title={(entry) => typeLabel(entry.eventType)}
      >
        {(entry) => (
          <>
            {categoryBadge(entry)}
            <Facts>
              <Fact label={t("events.table.target")}>{target(entry)}</Fact>
              <Fact label={t("events.table.details")}>
                <LogDetails guildId={guildId} entry={entry} full />
              </Fact>
              <Fact label={t("events.table.executor")}>{executor(entry)}</Fact>
              <Fact label={t("events.table.timestamp")}>{formatDateTime(entry.createdAt)}</Fact>
            </Facts>
          </>
        )}
      </DetailPanel>
    </div>
  );
}
