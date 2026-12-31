import { useState } from "react";
import { useTranslation } from "react-i18next";
import { EmptyState } from "../../../shared/components/EmptyState";
import { ListTable } from "../../../shared/components/ListTable";
import { LoadError } from "../../../shared/components/LoadError";
import { Pagination } from "../../../shared/components/Pagination";
import { formatDateTime } from "../../../shared/lib/format";
import { Badge } from "../../../shared/ui/badge";
import { TableSkeleton } from "../../../shared/ui/skeletons";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "../../../shared/ui/table";
import { useDashboardAuditLog, useDashboardRoles } from "../hooks/usePermissions";

const PAGE_SIZE = 25;

interface AuditLogProps {
  guildId: string;
  /** The server returns only someone's own entries unless they own the server. */
  ownOnly: boolean;
}

/** Who changed what on the dashboard. */
export function AuditLog({ guildId, ownOnly }: AuditLogProps) {
  const { t } = useTranslation("permissions");
  const [page, setPage] = useState(1);
  const { data, isLoading, error, refetch, isFetching } = useDashboardAuditLog(guildId, { page, limit: PAGE_SIZE });
  const { data: roles } = useDashboardRoles(guildId);

  if (isLoading) return <TableSkeleton columns={4} />;
  if (!data) return <LoadError error={error} onRetry={() => void refetch()} isRetrying={isFetching} />;

  return (
    <div className="space-y-4">
      {ownOnly && <p className="text-sm text-text-muted">{t("audit.ownOnly")}</p>}
      {data.entries.length === 0 ? (
        <EmptyState icon="description" title={t("audit.noEntries")} />
      ) : (
        <ListTable>
          <TableHeader>
            <TableRow>
              <TableHead>{t("audit.table.user")}</TableHead>
              <TableHead>{t("audit.table.action")}</TableHead>
              <TableHead className="hidden md:table-cell">{t("audit.table.target")}</TableHead>
              <TableHead>{t("audit.table.timestamp")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.entries.map((entry) => (
              <TableRow key={entry.id}>
                <TableCell>{entry.username}</TableCell>
                <TableCell className="font-mono text-xs break-all">{entry.action}</TableCell>
                <TableCell className="hidden text-text-muted md:table-cell">
                  <span className="flex flex-wrap items-center gap-2">
                    {entry.targetType && <Badge variant="outline">{entry.targetType}</Badge>}
                    <span className="break-all">
                      {roles?.find((role) => role.id === entry.targetId)?.name ?? entry.targetId ?? "\u2014"}
                    </span>
                  </span>
                </TableCell>
                <TableCell className="text-text-muted">{formatDateTime(entry.createdAt)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </ListTable>
      )}
      <Pagination page={page} totalPages={data.pages} onPage={setPage} />
    </div>
  );
}
