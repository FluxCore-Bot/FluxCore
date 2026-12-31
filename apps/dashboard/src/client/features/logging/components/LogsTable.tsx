import { useState, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useParams } from "@tanstack/react-router";
import { CheckCircle, XCircle, List } from "lucide-react";
import { useLogs } from "../hooks/useLogs";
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

const PAGE_SIZE = 10;

export function LogsTable() {
  const { t } = useTranslation("logs");
  const { guildId } = useParams({ from: "/guild/$guildId" });
  const { data: constants } = useConstants();
  const labels = useAutomationLabels(constants);
  const [ruleFilter, setRuleFilter] = useState("");
  const [dateRange, setDateRange] = useState("7d");
  const [page, setPage] = useState(1);
  const { data: logs, isLoading, error, refetch, isFetching } = useLogs(guildId, ruleFilter || undefined);

  const filteredLogs = useMemo(() => {
    if (!logs) return [];
    const now = Date.now();
    const rangeMs: Record<string, number> = {
      "1h": 3600_000,
      "24h": 86400_000,
      "7d": 604800_000,
    };
    const cutoff = now - (rangeMs[dateRange] ?? rangeMs["7d"]);
    return logs.filter((log) => new Date(log.executedAt).getTime() >= cutoff);
  }, [logs, dateRange]);

  const totalPages = Math.max(1, Math.ceil(filteredLogs.length / PAGE_SIZE));
  const paginatedLogs = filteredLogs.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  // Metrics
  const totalLogs = filteredLogs.length;
  const successCount = filteredLogs.filter((l) => l.success).length;
  const failureCount = totalLogs - successCount;
  const successRate = totalLogs > 0 ? ((successCount / totalLogs) * 100).toFixed(1) : "—";

  if (isLoading) return <TableSkeleton rows={8} />;
  if (!logs) {
    return <LoadError error={error} onRetry={() => void refetch()} isRetrying={isFetching} />;
  }

  return (
    <div className="space-y-5">
      {/* Metrics Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatsCard
          label={t("activity.stats.executionRate")}
          value={`${successRate}%`}
          icon={CheckCircle}
          accent="success"
        />
        <StatsCard
          label={t("activity.stats.totalFailures")}
          value={failureCount}
          icon={XCircle}
          accent="danger"
        />
        <StatsCard
          label={t("activity.stats.totalEntries")}
          value={totalLogs.toLocaleString()}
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
          <SelectTrigger className="w-32">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="1h">{t("activity.filter.last1h")}</SelectItem>
            <SelectItem value="24h">{t("activity.filter.last24h")}</SelectItem>
            <SelectItem value="7d">{t("activity.filter.last7d")}</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {!filteredLogs || filteredLogs.length === 0 ? (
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
                {paginatedLogs.map((log) => (
                  <TableRow key={log.id}>
                    <TableCell className="text-xs font-mono text-text-muted whitespace-nowrap">
                      {new Date(log.executedAt).toLocaleString()}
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
                to: Math.min(page * PAGE_SIZE, filteredLogs.length),
                total: filteredLogs.length.toLocaleString(),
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
