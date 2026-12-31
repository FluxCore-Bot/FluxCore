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
import { Icon } from "../../../shared/components/Icon";
import { Button } from "../../../shared/ui/button";
import { Badge } from "../../../shared/ui/badge";
import { EmptyState } from "../../../shared/components/EmptyState";
import { TableSkeleton } from "../../../shared/ui/skeletons";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "../../../shared/ui/table";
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

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <Icon name="list" size={20} className="text-accent" />
        <h2 className="text-lg font-semibold font-display">{t("events.title")}</h2>
        {data && (
          <Badge variant="outline" className="ms-auto text-xs font-mono">
            {t("events.filter.entries", { count: formatNumber(data.total) })}
          </Badge>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <Select
          value={category}
          onValueChange={(v) => {
            setCategory(v);
            setPage(1);
          }}
        >
          <SelectTrigger className="w-44" aria-label={t("events.table.category")}>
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
        <>
          <div className="overflow-x-auto rounded-lg bg-surface-low shadow-2xl glass-edge">
            <Table className="min-w-160">
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>{t("events.table.timestamp")}</TableHead>
                  <TableHead>{t("events.table.category")}</TableHead>
                  <TableHead>{t("events.table.event")}</TableHead>
                  <TableHead>{t("events.table.target")}</TableHead>
                  <TableHead>{t("events.table.details")}</TableHead>
                  <TableHead>{t("events.table.executor")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.entries.map((entry) => (
                  <TableRow key={entry.id}>
                    <TableCell className="text-xs font-mono text-text-muted whitespace-nowrap">
                      {formatDateTime(entry.createdAt)}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant="secondary"
                        className={`inline-flex items-center gap-1 text-xs ${CATEGORY_COLORS[entry.category] ?? ""}`}
                      >
                        <Icon
                          name={CATEGORY_ICONS[entry.category] ?? "circle"}
                          size={12}
                        />
                        {t(`events.categories.${entry.category}`, { defaultValue: entry.category })}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-sm font-mono">
                      {entry.eventType}
                    </TableCell>
                    <TableCell className="text-sm">{target(entry)}</TableCell>
                    <TableCell>
                      <LogDetails guildId={guildId} entry={entry} />
                    </TableCell>
                    <TableCell className="text-sm">
                      {entry.executorId ? (
                        <MemberName guildId={guildId} id={entry.executorId} people={people} />
                      ) : (
                        "\u2014"
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {/* Pagination */}
          <div className="flex flex-col gap-2 text-sm text-text-muted sm:flex-row sm:items-center sm:justify-between">
            <span className="text-xs sm:text-sm">
              {t("events.pagination.page", { page, total: totalPages, count: formatNumber(data.total) })}
            </span>
            <div className="flex gap-1">
              <Button
                variant="ghost"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
              >
                {t("events.pagination.previous")}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                {t("events.pagination.next")}
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
