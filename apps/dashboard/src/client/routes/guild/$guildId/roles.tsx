import { useState } from "react";
import { useParams } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { usePermissions } from "../../../features/permissions/hooks/usePermissions";
import { RolePanelEditor } from "../../../features/roles/components/RolePanelEditor";
import { useDeleteRolePanel, useRolePanels, useSendRolePanel } from "../../../features/roles/hooks/useRolePanels";
import { ChannelName } from "../../../shared/components/ChannelName";
import { PanelPresence } from "../../../shared/components/PanelPresence";
import { ConfirmDialog } from "../../../shared/components/ConfirmDialog";
import { EmptyState } from "../../../shared/components/EmptyState";
import { Icon } from "../../../shared/components/Icon";
import { ListRow, ListTable, OpenButton } from "../../../shared/components/ListTable";
import { PageHeader } from "../../../shared/components/PageHeader";
import { StatLine } from "../../../shared/components/StatLine";
import { ApiError } from "../../../shared/lib/client";
import type { RolePanelItem } from "../../../shared/lib/schemas";
import { toastOutcome } from "../../../shared/lib/toastOutcome";
import { Badge } from "../../../shared/ui/badge";
import { Button } from "../../../shared/ui/button";
import { PageSkeleton } from "../../../shared/ui/skeletons";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "../../../shared/ui/table";

export function RolesPage() {
  const { guildId } = useParams({ from: "/guild/$guildId" });
  const { t } = useTranslation(["roles", "common"]);
  const canManage = usePermissions(guildId).can("roles.panels.manage");
  const { data: panels } = useRolePanels(guildId);
  const deletePanel = useDeleteRolePanel(guildId);
  const sendPanel = useSendRolePanel(guildId);
  const [editing, setEditing] = useState<RolePanelItem | "new" | null>(null);
  const [deleting, setDeleting] = useState<RolePanelItem | null>(null);

  if (!panels) return <PageSkeleton tabs={false} />;

  const deploy = (panel: RolePanelItem) =>
    sendPanel.mutate(panel.id, {
      onSuccess: (done) => toastOutcome(t("toast.deployed"), done),
      onError: (err) => toast.error(err instanceof ApiError ? err.message : t("toast.deployFailed")),
    });

  function confirmDelete() {
    if (!deleting) return;
    deletePanel.mutate(deleting.id, {
      onSuccess: () => toast.success(t("toast.deleted")),
      onError: (err) => toast.error(err instanceof ApiError ? err.message : t("toast.deleteFailed")),
    });
  }

  const create = canManage && (
    <Button onClick={() => setEditing("new")}>
      <Icon name="add" size={16} />
      {t("dialog.createPanel")}
    </Button>
  );

  return (
    <div className="space-y-6">
      <PageHeader title={t("title")} subtitle={t("subtitle")} actions={create} />

      {panels.length === 0 ? (
        <EmptyState icon="dashboard" title={t("empty")} action={create} />
      ) : (
        <div className="space-y-4">
          <StatLine
            stats={[
              { label: t("stats.totalPanels"), value: panels.length },
              { label: t("stats.deployed"), value: panels.filter((panel) => panel.messageId).length },
              { label: t("stats.totalRoles"), value: panels.reduce((sum, panel) => sum + panel.roles.length, 0) },
            ]}
          />
          <ListTable>
            <TableHeader>
              <TableRow>
                <TableHead>{t("table.name")}</TableHead>
                <TableHead className="hidden md:table-cell">{t("form.channel")}</TableHead>
                <TableHead className="hidden md:table-cell">{t("table.type")}</TableHead>
                <TableHead className="hidden md:table-cell">{t("table.mode")}</TableHead>
                <TableHead className="hidden md:table-cell">{t("table.roles")}</TableHead>
                <TableHead>{t("table.status")}</TableHead>
                {canManage && (
                  <TableHead>
                    <span className="sr-only">{t("actions.deploy")}</span>
                  </TableHead>
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {panels.map((panel) => (
                <ListRow key={panel.id} open={panel === editing} onOpen={() => setEditing(panel)}>
                  <TableCell>
                    <OpenButton
                      open={panel === editing}
                      onOpen={() => setEditing(panel)}
                      label={`${t("common:actions.edit")}: ${panel.name}`}
                      className="h-auto py-1.5 font-body text-sm whitespace-normal text-text"
                    >
                      {panel.name}
                    </OpenButton>
                  </TableCell>
                  <TableCell className="hidden md:table-cell">
                    <ChannelName guildId={guildId} id={panel.channelId} />
                  </TableCell>
                  <TableCell className="hidden md:table-cell">{t(`panelTypes.${panel.type}`)}</TableCell>
                  <TableCell className="hidden md:table-cell">{t(`panelModes.${panel.mode}`)}</TableCell>
                  <TableCell className="hidden tabular-nums md:table-cell">{panel.roles.length}</TableCell>
                  <TableCell>
                    <Badge variant={panel.messageId ? "success" : "outline"}>
                      {t(panel.messageId ? "status.deployed" : "status.draft")}
                    </Badge>
                  </TableCell>
                  {canManage && (
                    <TableCell>
                      <div className="flex justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 pointer-coarse:h-11 pointer-coarse:w-11"
                          onClick={() => deploy(panel)}
                          disabled={sendPanel.isPending || panel.roles.length === 0}
                          title={t("actions.deploy")}
                          aria-label={`${t("actions.deploy")}: ${panel.name}`}
                        >
                          <Icon name="send" size={16} />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 hover:text-danger pointer-coarse:h-11 pointer-coarse:w-11"
                          onClick={() => setDeleting(panel)}
                          disabled={deletePanel.isPending}
                          title={t("common:actions.delete")}
                          aria-label={`${t("common:actions.delete")}: ${panel.name}`}
                        >
                          <Icon name="delete" size={16} />
                        </Button>
                      </div>
                    </TableCell>
                  )}
                </ListRow>
              ))}
            </TableBody>
          </ListTable>
        </div>
      )}

      <PanelPresence>
        {editing && (
          <RolePanelEditor
            key={editing === "new" ? "new" : editing.id}
            guildId={guildId}
            panel={editing === "new" ? null : editing}
            readOnly={!canManage}
            onClose={() => setEditing(null)}
          />
        )}
      </PanelPresence>
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => { if (!open) setDeleting(null); }}
        title={deleting ? `${t("common:actions.delete")}: ${deleting.name}` : ""}
        description={t("confirmDeletePanel")}
        confirmLabel={t("common:actions.delete")}
        destructive
        onConfirm={confirmDelete}
      />
    </div>
  );
}
