import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useParams } from "@tanstack/react-router";
import { useLogs } from "../hooks/useLogs";
import { useDebounced } from "../../../shared/hooks/useDebounced";
import { useConstants } from "../../../shared/hooks/useConstants";
import { LoadError } from "../../../shared/components/LoadError";
import { Icon } from "../../../shared/components/Icon";
import { Input } from "../../../shared/ui/input";
import { Badge } from "../../../shared/ui/badge";
import { DetailPanel, Fact, Facts, FullText } from "../../../shared/components/DetailPanel";
import { ListRow, ListTable, OpenButton } from "../../../shared/components/ListTable";
import { Pagination } from "../../../shared/components/Pagination";
import { StatLine } from "../../../shared/components/StatLine";
import type { ActionLog } from "../../../shared/lib/schemas";
import { TableHeader, TableBody, TableRow, TableHead, TableCell } from "../../../shared/ui/table";
import { EmptyState } from "../../../shared/components/EmptyState";
import { TableSkeleton } from "../../../shared/ui/skeletons";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../../shared/ui/select";
import { useAutomationLabels } from "../../automation/lib/labels";
import { formatDateTime, formatNumber } from "../../../shared/lib/format";

const PAGE_SIZE = 10;
const RANGE_HOURS: Record<string, number> = { "1h": 1, "24h": 24, "7d": 168 };

export function LogsTable() {
  const { t } = useTranslation("logs");
  const { guildId } = useParams({ from: "/guild/$guildId" });
  const { data: constants } = useConstants();
  const labels = useAutomationLabels(constants);
  const [ruleFilter, setRuleFilter] = useState("");
  const [dateRange, setDateRange] = useState("7d");
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState<number>();
  const { data, isLoading, error, refetch, isFetching } = useLogs(guildId, {
    ruleName: useDebounced(ruleFilter.trim(), 300) || undefined,
    hours: RANGE_HOURS[dateRange] ?? RANGE_HOURS["7d"],
    page,
    limit: PAGE_SIZE,
  });

  if (isLoading) return <TableSkeleton rows={8} />;
  if (!data) {
    return <LoadError error={error} onRetry={() => void refetch()} isRetrying={isFetching} />;
  }

  const { logs, total, failed } = data;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const successRate = total > 0 ? `${(((total - failed) / total) * 100).toFixed(1)}%` : "\u2014";

  const status = (log: ActionLog) => (
    <Badge variant={log.success ? "success" : "destructive"}>
      {log.success ? t("activity.table.success") : t("activity.table.failed")}
    </Badge>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full sm:w-64">
          <Icon name="search" size={16} className="absolute inset-s-3 top-1/2 -translate-y-1/2 text-text-muted" />
          <Input
            type="text"
            value={ruleFilter}
            onChange={(e) => { setRuleFilter(e.target.value); setPage(1); }}
            placeholder={t("activity.filter.search")}
            aria-label={t("activity.filter.search")}
            className="ps-10"
          />
        </div>
        <Select value={dateRange} onValueChange={(v) => { setDateRange(v); setPage(1); }}>
          <SelectTrigger className="w-32" aria-label={t("activity.table.timestamp")}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="1h">{t("activity.filter.last1h")}</SelectItem>
            <SelectItem value="24h">{t("activity.filter.last24h")}</SelectItem>
            <SelectItem value="7d">{t("activity.filter.last7d")}</SelectItem>
          </SelectContent>
        </Select>
        <div className="ms-auto">
          <StatLine
            stats={[
              { label: t("activity.stats.executionRate"), value: successRate },
              { label: t("activity.stats.totalFailures"), value: formatNumber(failed) },
              { label: t("activity.stats.totalEntries"), value: formatNumber(total) },
            ]}
          />
        </div>
      </div>

      {logs.length === 0 ? (
        <EmptyState
          icon="description"
          title={t("activity.empty.title")}
          description={t("activity.empty.description")}
        />
      ) : (
        <ListTable>
          <TableHeader>
            <TableRow>
              <TableHead>{t("activity.table.ruleName")}</TableHead>
              <TableHead className="hidden md:table-cell">{t("activity.table.eventType")}</TableHead>
              <TableHead className="hidden md:table-cell">{t("activity.table.action")}</TableHead>
              <TableHead>{t("activity.table.status")}</TableHead>
              <TableHead className="hidden lg:table-cell">{t("activity.table.details")}</TableHead>
              <TableHead className="hidden md:table-cell">{t("activity.table.timestamp")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {logs.map((log) => (
              <ListRow key={log.id} open={log.id === openId} onOpen={() => setOpenId(log.id)}>
                <TableCell>
                  <OpenButton
                    open={log.id === openId}
                    onOpen={() => setOpenId(log.id)}
                    className="h-auto py-1.5 font-body text-sm whitespace-normal text-text"
                  >
                    {log.ruleName}
                  </OpenButton>
                </TableCell>
                <TableCell className="hidden text-text-muted md:table-cell">{labels.eventLabel(log.eventType)}</TableCell>
                <TableCell className="hidden text-text-muted md:table-cell">{labels.actionLabel(log.actionType)}</TableCell>
                <TableCell>{status(log)}</TableCell>
                <TableCell className={`hidden max-w-64 truncate lg:table-cell ${log.error ? "text-danger" : "text-text-muted"}`}>
                  {log.error ?? "\u2014"}
                </TableCell>
                <TableCell className="hidden whitespace-nowrap text-text-muted md:table-cell">
                  {formatDateTime(log.executedAt)}
                </TableCell>
              </ListRow>
            ))}
          </TableBody>
        </ListTable>
      )}

      <Pagination page={page} totalPages={totalPages} onPage={setPage} />

      <DetailPanel
        item={logs.find((log) => log.id === openId)}
        items={logs}
        onOpen={(log) => setOpenId(log.id)}
        onClose={() => setOpenId(undefined)}
        title={(log) => log.ruleName}
      >
        {(log) => (
          <>
            {status(log)}
            <Facts>
              {log.error && (
                <Fact label={t("activity.table.details")}>
                  <FullText>{log.error}</FullText>
                </Fact>
              )}
              <Fact label={t("activity.table.eventType")}>{labels.eventLabel(log.eventType)}</Fact>
              <Fact label={t("activity.table.action")}>{labels.actionLabel(log.actionType)}</Fact>
              <Fact label={t("activity.table.timestamp")}>{formatDateTime(log.executedAt)}</Fact>
            </Facts>
          </>
        )}
      </DetailPanel>
    </div>
  );
}
