import { useState } from "react";
import { useParams } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { usePermissions } from "../../../features/permissions/hooks/usePermissions";
import { ScheduledMessageEditor } from "../../../features/scheduled/components/ScheduledMessageEditor";
import {
  useDeleteScheduledMessage,
  useScheduledMessages,
  useTestScheduledMessage,
  useUpdateScheduledMessage,
} from "../../../features/scheduled/hooks/useScheduledMessages";
import { presetFor } from "../../../features/scheduled/lib/schedule";
import { ChannelName } from "../../../shared/components/ChannelName";
import { PanelPresence } from "../../../shared/components/PanelPresence";
import { ConfirmDialog } from "../../../shared/components/ConfirmDialog";
import { EmptyState } from "../../../shared/components/EmptyState";
import { Icon } from "../../../shared/components/Icon";
import { ListRow, ListTable, OpenButton } from "../../../shared/components/ListTable";
import { PageHeader } from "../../../shared/components/PageHeader";
import { Pagination } from "../../../shared/components/Pagination";
import { StatLine } from "../../../shared/components/StatLine";
import { ApiError } from "../../../shared/lib/client";
import { formatDateTime } from "../../../shared/lib/format";
import type { ScheduledMessage } from "../../../shared/lib/schemas";
import { Button } from "../../../shared/ui/button";
import { PageSkeleton, TableSkeleton } from "../../../shared/ui/skeletons";
import { Switch } from "../../../shared/ui/switch";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "../../../shared/ui/table";

const PAGE_SIZE = 10;

export function ScheduledMessagesPage() {
  const { guildId } = useParams({ from: "/guild/$guildId" });
  const { t } = useTranslation(["scheduled", "common"]);
  const { can } = usePermissions(guildId);
  const canManage = can("scheduled.messages.manage");
  const canTest = can("scheduled.messages.execute");
  const [page, setPage] = useState(1);
  const { data, isLoading } = useScheduledMessages(guildId, { page, limit: PAGE_SIZE });
  const updateMessage = useUpdateScheduledMessage(guildId);
  const deleteMessage = useDeleteScheduledMessage(guildId);
  const testMessage = useTestScheduledMessage(guildId);
  const [editing, setEditing] = useState<ScheduledMessage | "new" | null>(null);
  const [deleting, setDeleting] = useState<ScheduledMessage | null>(null);

  if (!data && page === 1) return <PageSkeleton tabs={false} />;

  const failed = (key: string) => (err: Error) => toast.error(err instanceof ApiError ? err.message : t(key));
  const messages = data?.messages ?? [];

  const create = canManage && (
    <Button onClick={() => setEditing("new")}>
      <Icon name="add" size={16} />
      {t("actions.newMessage")}
    </Button>
  );

  return (
    <div className="space-y-6">
      <PageHeader title={t("title")} subtitle={t("subtitle")} actions={create} />

      {isLoading ? (
        <TableSkeleton columns={6} />
      ) : messages.length === 0 ? (
        <EmptyState icon="schedule" title={t("empty.title")} description={t("empty.description")} action={create} />
      ) : (
        <div className="space-y-4">
          <StatLine stats={[{ label: t("stats.totalMessages"), value: data?.total ?? "\u2014" }]} />
          <ListTable>
            <TableHeader>
              <TableRow>
                <TableHead>{t("table.name")}</TableHead>
                <TableHead className="hidden md:table-cell">{t("table.channel")}</TableHead>
                <TableHead className="hidden md:table-cell">{t("table.schedule")}</TableHead>
                <TableHead className="hidden md:table-cell">{t("table.nextRun")}</TableHead>
                <TableHead>{t("stats.active")}</TableHead>
                {(canManage || canTest) && (
                  <TableHead>
                    <span className="sr-only">{t("actions.testSend")}</span>
                  </TableHead>
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {messages.map((message) => {
                const preset = presetFor(message.cronExpr);
                return (
                  <ListRow key={message.id} open={message === editing} onOpen={() => setEditing(message)}>
                    <TableCell>
                      <OpenButton
                        open={message === editing}
                        onOpen={() => setEditing(message)}
                        label={`${t("actions.edit")}: ${message.name}`}
                        className="h-auto py-1.5 font-body text-sm whitespace-normal text-text"
                      >
                        {message.name}
                      </OpenButton>
                    </TableCell>
                    <TableCell className="hidden md:table-cell">
                      <ChannelName guildId={guildId} id={message.channelId} />
                    </TableCell>
                    <TableCell className="hidden md:table-cell">
                      {preset ? t(`cronPresets.${preset}`) : <code className="font-mono text-xs">{message.cronExpr}</code>}
                    </TableCell>
                    <TableCell className="hidden whitespace-nowrap text-text-muted md:table-cell">
                      {message.enabled && message.nextRunAt ? formatDateTime(message.nextRunAt) : t("never")}
                    </TableCell>
                    <TableCell>
                      <Switch
                        aria-label={`${t("form.enabled")}: ${message.name}`}
                        checked={message.enabled}
                        disabled={!canManage}
                        onCheckedChange={(enabled) =>
                          updateMessage.mutate({ id: message.id, enabled }, { onError: failed("toast.updateFailed") })
                        }
                      />
                    </TableCell>
                    {(canManage || canTest) && (
                      <TableCell>
                        <div className="flex justify-end gap-1">
                          {canTest && (
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 pointer-coarse:h-11 pointer-coarse:w-11"
                              onClick={() =>
                                testMessage.mutate(message.id, {
                                  onSuccess: () => toast.success(t("toast.testSent")),
                                  onError: failed("toast.testFailed"),
                                })
                              }
                              disabled={testMessage.isPending}
                              title={t("actions.testSend")}
                              aria-label={`${t("actions.testSend")}: ${message.name}`}
                            >
                              <Icon name="send" size={16} />
                            </Button>
                          )}
                          {canManage && (
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 hover:text-danger pointer-coarse:h-11 pointer-coarse:w-11"
                              onClick={() => setDeleting(message)}
                              title={t("actions.delete")}
                              aria-label={`${t("actions.delete")}: ${message.name}`}
                            >
                              <Icon name="delete" size={16} />
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    )}
                  </ListRow>
                );
              })}
            </TableBody>
          </ListTable>
        </div>
      )}
      <Pagination page={page} totalPages={Math.ceil((data?.total ?? 0) / PAGE_SIZE)} onPage={setPage} />

      <PanelPresence>
        {editing && (
          <ScheduledMessageEditor
            key={editing === "new" ? "new" : editing.id}
            guildId={guildId}
            message={editing === "new" ? null : editing}
            readOnly={!canManage}
            onClose={() => setEditing(null)}
          />
        )}
      </PanelPresence>
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => { if (!open) setDeleting(null); }}
        title={deleting ? `${t("actions.delete")}: ${deleting.name}` : ""}
        description={t("common:confirm.deleteMessage")}
        confirmLabel={t("actions.delete")}
        destructive
        onConfirm={() => {
          if (!deleting) return;
          deleteMessage.mutate(deleting.id, {
            onSuccess: () => toast.success(t("toast.deleted")),
            onError: failed("toast.deleteFailed"),
          });
        }}
      />
    </div>
  );
}
