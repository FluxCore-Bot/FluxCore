import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { MemberFilter } from "../../moderation/components/MemberFilter";
import { usePermissions } from "../../permissions/hooks/usePermissions";
import { ConfirmDialog } from "../../../shared/components/ConfirmDialog";
import { DetailPanel, Fact, Facts, FullText } from "../../../shared/components/DetailPanel";
import { DiscordUser } from "../../../shared/components/DiscordUser";
import { EmptyState } from "../../../shared/components/EmptyState";
import { Icon } from "../../../shared/components/Icon";
import { ListRow, ListTable, OpenButton } from "../../../shared/components/ListTable";
import { MemberName } from "../../../shared/components/MemberName";
import { Pagination } from "../../../shared/components/Pagination";
import { usePeople } from "../../../shared/hooks/usePeople";
import { ApiError } from "../../../shared/lib/client";
import { formatDate, formatDateTime } from "../../../shared/lib/format";
import type { Warning } from "../../../shared/lib/schemas";
import { Button } from "../../../shared/ui/button";
import { TableSkeleton } from "../../../shared/ui/skeletons";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "../../../shared/ui/table";
import { useClearUserWarnings, useDeleteWarning, useWarnings } from "../hooks/useWarnings";

const PAGE_SIZE = 10;

interface WarningListProps {
  guildId: string;
  /** Member to show warnings of, or "" for everyone. */
  user: string;
  page: number;
  onUser: (user: string) => void;
  onPage: (page: number) => void;
}

export function WarningList({ guildId, user, page, onUser, onPage }: WarningListProps) {
  const { t } = useTranslation(["warnings", "moderation", "common"]);
  const canManage = usePermissions(guildId).can("moderation.warnings.manage");
  const { data, isLoading } = useWarnings(guildId, { userId: user || undefined, page, limit: PAGE_SIZE });
  const deleteWarning = useDeleteWarning(guildId);
  const clearUserWarnings = useClearUserWarnings(guildId);

  const [openId, setOpenId] = useState<number>();
  const [deleting, setDeleting] = useState<Warning | null>(null);
  const [deletingAll, setDeletingAll] = useState(false);

  const warnings = data?.warnings ?? [];
  const people = usePeople(guildId, [user, ...warnings.flatMap((w) => [w.userId, w.moderatorId])]);
  const nameOf = (id: string) => people.get(id)?.displayName ?? id;
  const totalPages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;

  // Deleting the last warning on the last page would leave us past the end,
  // which looks as if there were none at all.
  useEffect(() => {
    if (data && page > totalPages) onPage(totalPages);
  }, [data, page, totalPages, onPage]);

  function confirmDelete() {
    if (!deleting) return;
    deleteWarning.mutate(deleting.id, {
      onSuccess: () => toast.success(t("toast.warningRemoved")),
      onError: (err) => toast.error(err instanceof ApiError ? err.message : t("toast.warningsFailed")),
    });
  }

  function confirmDeleteAll() {
    clearUserWarnings.mutate(user, {
      onSuccess: () => toast.success(t("toast.allCleared")),
      onError: (err) => toast.error(err instanceof ApiError ? err.message : t("toast.clearFailed")),
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <MemberFilter
          guildId={guildId}
          label={t("table.user")}
          anyLabel={t("moderation:filter.anyMember")}
          value={user}
          onChange={onUser}
        />
        {/* Away from the filter: this deletes, it does not reset the view. */}
        {user && canManage && (data?.total ?? 0) > 0 && (
          <Button
            variant="outline"
            size="sm"
            className="text-danger"
            onClick={() => setDeletingAll(true)}
            disabled={clearUserWarnings.isPending}
          >
            {t("deleteAll", { total: data?.total })}
          </Button>
        )}
      </div>

      {isLoading ? (
        <TableSkeleton columns={6} />
      ) : warnings.length === 0 ? (
        <EmptyState
          icon="warning"
          title={user ? t("common:empty.noResults") : t("noWarnings")}
          description={user ? undefined : t("noWarningsDesc")}
        />
      ) : (
        <ListTable>
          <TableHeader>
            <TableRow>
              <TableHead>{t("table.id")}</TableHead>
              <TableHead>{t("table.user")}</TableHead>
              <TableHead className="hidden md:table-cell">{t("table.moderator")}</TableHead>
              <TableHead>{t("table.reason")}</TableHead>
              <TableHead className="hidden md:table-cell">{t("table.date")}</TableHead>
              {canManage && (
                <TableHead className="hidden md:table-cell">
                  <span className="sr-only">{t("common:actions.delete")}</span>
                </TableHead>
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {warnings.map((w) => (
              <ListRow key={w.id} open={w.id === openId} onOpen={() => setOpenId(w.id)}>
                <TableCell>
                  <OpenButton open={w.id === openId} onOpen={() => setOpenId(w.id)} label={t("details", { id: w.id })}>
                    #{w.id}
                  </OpenButton>
                </TableCell>
                <TableCell>
                  <MemberName guildId={guildId} id={w.userId} people={people} showId />
                </TableCell>
                <TableCell className="hidden md:table-cell">
                  <DiscordUser id={w.moderatorId} user={people.get(w.moderatorId)} />
                </TableCell>
                <TableCell className="w-full min-w-24 text-text-muted">
                  <p dir="auto" className="line-clamp-2 wrap-break-word">
                    {w.reason}
                  </p>
                </TableCell>
                <TableCell className="hidden whitespace-nowrap text-text-muted md:table-cell">
                  {formatDate(w.createdAt)}
                </TableCell>
                {canManage && (
                  <TableCell className="hidden md:table-cell">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 hover:text-danger pointer-coarse:h-11 pointer-coarse:w-11"
                      onClick={() => setDeleting(w)}
                      disabled={deleteWarning.isPending}
                      aria-label={`${t("common:actions.delete")} #${w.id}`}
                    >
                      <Icon name="delete" size={16} />
                    </Button>
                  </TableCell>
                )}
              </ListRow>
            ))}
          </TableBody>
        </ListTable>
      )}

      <Pagination page={page} totalPages={totalPages} onPage={onPage} />

      <DetailPanel
        item={warnings.find((w) => w.id === openId)}
        items={warnings}
        onOpen={(w) => setOpenId(w.id)}
        onClose={() => setOpenId(undefined)}
        title={(w) => t("details", { id: w.id })}
        footer={(w) =>
          canManage && (
            <Button
              variant="ghost"
              size="sm"
              className="text-danger hover:text-danger pointer-coarse:h-11"
              onClick={() => setDeleting(w)}
            >
              <Icon name="delete" size={16} />
              {t("common:actions.delete")}
            </Button>
          )
        }
      >
        {(w) => (
          <Facts>
            <Fact label={t("table.reason")}>
              <FullText>{w.reason}</FullText>
            </Fact>
            <Fact label={t("table.user")}>
              <MemberName guildId={guildId} id={w.userId} people={people} showId />
            </Fact>
            <Fact label={t("table.moderator")}>
              <DiscordUser id={w.moderatorId} user={people.get(w.moderatorId)} />
            </Fact>
            <Fact label={t("table.date")}>{formatDateTime(w.createdAt)}</Fact>
          </Facts>
        )}
      </DetailPanel>

      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => { if (!open) setDeleting(null); }}
        title={t("deleteTitle", { id: deleting?.id })}
        description={
          deleting
            ? `${nameOf(deleting.userId)}: ${deleting.reason}\n\n${t("moderation:deleteDialog.irreversible")}`
            : ""
        }
        confirmLabel={t("common:actions.delete")}
        destructive
        onConfirm={confirmDelete}
      />
      <ConfirmDialog
        open={deletingAll}
        onOpenChange={setDeletingAll}
        title={t("deleteAllTitle", { total: data?.total, name: nameOf(user) })}
        description={t("moderation:deleteDialog.irreversible")}
        confirmLabel={t("deleteAll", { total: data?.total })}
        destructive
        onConfirm={confirmDeleteAll}
      />
    </div>
  );
}
