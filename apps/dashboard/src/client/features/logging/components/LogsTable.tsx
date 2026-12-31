import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useParams } from "@tanstack/react-router";
import { CheckCircle, XCircle, List } from "lucide-react";
import { useLogs } from "../hooks/useLogs";
import { useDebounced } from "../../../shared/hooks/useDebounced";
import { useConstants } from "../../../shared/hooks/useConstants";
import { LoadError } from "../../../shared/components/LoadError";
import { Icon } from "../../../shared/components/Icon";
import { Input } from "../../../shared/ui/input";
import { Badge } from "../../../shared/ui/badge";
import { Button } from "../../../shared/ui/button";
import { StatsCard } from "../../../shared/components/StatsCard";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "../../../shared/ui/table";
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

  return (
    <div className="space-y-5">
      {/* Metrics Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatsCard
          label={t("activity.stats.executionRate")}
          value={successRate}
          icon={CheckCircle}
          accent="success"
        />
        <StatsCard
          label={t("activity.stats.totalFailures")}
          value={formatNumber(failed)}
          icon={XCircle}
          accent="danger"
        />
        <StatsCard
          label={t("activity.stats.totalEntries")}
          value={formatNumber(total)}
          icon={List}
          accent="primary"
        />
      </div>

      {/* Filters Row */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full sm:w-64">
          <Icon name="search" size={16} className="absolute inset-s-3 top-1/2 -translate-y-1/2 text-text-muted" />
          <Input
            type="text"
            value={ruleFilter}
            onChange={(e) => { setRuleFilter(e.target.value); setPage(1); }}
            placeholder={t("activity.filter.search")}
            aria-label={t("activity.filter.search")}
            className="ps-10 font-mono"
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
      </div>

      {logs.length === 0 ? (
        <EmptyState
          icon="description"
          title={t("activity.empty.title")}
          description={t("activity.empty.description")}
        />
      ) : (
        <>
          <div className="overflow-x-auto rounded-lg bg-surface-low shadow-2xl glass-edge">
            <Table className="min-w-160">
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>{t("activity.table.timestamp")}</TableHead>
                  <TableHead>{t("activity.table.ruleName")}</TableHead>
                  <TableHead>{t("activity.table.eventType")}</TableHead>
                  <TableHead>{t("activity.table.action")}</TableHead>
                  <TableHead className="text-center">{t("activity.table.status")}</TableHead>
                  <TableHead>{t("activity.table.details")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {logs.map((log) => (
                  <TableRow key={log.id}>
                    <TableCell className="text-xs font-mono text-text-muted whitespace-nowrap">
                      {formatDateTime(log.executedAt)}
                    </TableCell>
                    <TableCell className="text-sm font-semibold">{log.ruleName}</TableCell>
                    <TableCell className="text-sm text-text-muted">
                      {labels.eventLabel(log.eventType)}
                    </TableCell>
                    <TableCell className="text-sm text-text-muted">
                      {labels.actionLabel(log.actionType)}
                    </TableCell>
                    <TableCell className="text-center">
                      <Badge variant={log.success ? "success" : "destructive"}>
                        {log.success ? t("activity.table.success") : t("activity.table.failed")}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs text-danger max-w-48 truncate">
                      {log.error ?? "—"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {/* Pagination */}
          <div className="flex flex-col gap-2 text-sm text-text-muted sm:flex-row sm:items-center sm:justify-between">
            <span className="text-xs sm:text-sm">
              {t("activity.pagination.showing", {
                from: (page - 1) * PAGE_SIZE + 1,
                to: Math.min(page * PAGE_SIZE, total),
                total: formatNumber(total),
              })}
            </span>
            <div className="flex gap-1">
              <Button
                variant="ghost"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
              >
                {t("activity.pagination.previous")}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                {t("activity.pagination.next")}
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
