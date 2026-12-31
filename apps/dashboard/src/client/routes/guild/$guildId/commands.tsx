import { useState } from "react";
import { useParams } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { CommandEditor } from "../../../features/commands/components/CommandEditor";
import {
  useCustomCommands,
  useDeleteCustomCommand,
  useUpdateCustomCommand,
} from "../../../features/commands/hooks/useCustomCommands";
import { usePermissions } from "../../../features/permissions/hooks/usePermissions";
import { PanelPresence } from "../../../shared/components/PanelPresence";
import { ConfirmDialog } from "../../../shared/components/ConfirmDialog";
import { EmptyState } from "../../../shared/components/EmptyState";
import { Icon } from "../../../shared/components/Icon";
import { ListRow, ListTable, OpenButton } from "../../../shared/components/ListTable";
import { PageHeader } from "../../../shared/components/PageHeader";
import { StatLine } from "../../../shared/components/StatLine";
import { ApiError } from "../../../shared/lib/client";
import type { CustomCommandItem } from "../../../shared/lib/schemas";
import { Button } from "../../../shared/ui/button";
import { PageSkeleton } from "../../../shared/ui/skeletons";
import { Switch } from "../../../shared/ui/switch";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "../../../shared/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../../shared/ui/tabs";

const VARIABLES = ["user", "username", "userId", "server", "channel", "channelName", "memberCount"];

/** The texts start with the variable itself, which has its own column here. */
const describe = (text: string) => text.replace(/^\{\w+\}\s*[\u2014\u2013:-]\s*/, "");

export function CommandsPage() {
  const { guildId } = useParams({ from: "/guild/$guildId" });
  const { t } = useTranslation(["commands", "common"]);
  const canManage = usePermissions(guildId).can("commands.list.manage");
  const { data: commands } = useCustomCommands(guildId);
  const updateCommand = useUpdateCustomCommand(guildId);
  const deleteCommand = useDeleteCustomCommand(guildId);
  const [editing, setEditing] = useState<CustomCommandItem | "new" | null>(null);
  const [deleting, setDeleting] = useState<CustomCommandItem | null>(null);

  if (!commands) return <PageSkeleton tabCount={2} />;

  const failed = (key: string) => (err: Error) => toast.error(err instanceof ApiError ? err.message : t(key));
  const shownName = (command: CustomCommandItem) =>
    command.triggerType === "command" ? `!${command.name}` : command.name;

  const create = canManage && (
    <Button onClick={() => setEditing("new")}>
      <Icon name="add" size={16} />
      {t("dialog.createCommand")}
    </Button>
  );

  return (
    <div className="space-y-6">
      <PageHeader title={t("title")} subtitle={t("subtitle")} actions={create} />

      <Tabs defaultValue="commands">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <TabsList>
            <TabsTrigger value="commands">{t("tabs.commands")}</TabsTrigger>
            <TabsTrigger value="variables">{t("tabs.variables")}</TabsTrigger>
          </TabsList>
          <StatLine
            stats={[
              { label: t("stats.totalCommands"), value: t("stats.limit", { count: commands.length }) },
              { label: t("stats.enabled"), value: commands.filter((command) => command.enabled).length },
            ]}
          />
        </div>

        <TabsContent value="commands" className="mt-4">
          {commands.length === 0 ? (
            <EmptyState icon="terminal" title={t("empty")} description={t("subtitle")} action={create} />
          ) : (
            <ListTable>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("table.name")}</TableHead>
                  <TableHead className="hidden md:table-cell">{t("table.trigger")}</TableHead>
                  <TableHead className="hidden md:table-cell">{t("table.response")}</TableHead>
                  <TableHead className="hidden md:table-cell">{t("table.cooldown")}</TableHead>
                  <TableHead>{t("options.enabled")}</TableHead>
                  {canManage && (
                    <TableHead>
                      <span className="sr-only">{t("common:actions.delete")}</span>
                    </TableHead>
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {commands.map((command) => (
                  <ListRow key={command.id} open={command === editing} onOpen={() => setEditing(command)}>
                    <TableCell>
                      <OpenButton
                        open={command === editing}
                        onOpen={() => setEditing(command)}
                        label={`${t("common:actions.edit")}: ${shownName(command)}`}
                        className="h-auto py-1.5 text-sm break-all whitespace-normal text-text"
                      >
                        {shownName(command)}
                      </OpenButton>
                    </TableCell>
                    <TableCell className="hidden md:table-cell">{t(`triggerTypes.${command.triggerType}`)}</TableCell>
                    <TableCell className="hidden md:table-cell">
                      {t(command.response.type === "embed" ? "badge.embed" : "badge.text")}
                    </TableCell>
                    <TableCell className="hidden tabular-nums md:table-cell">
                      {command.cooldown > 0 ? `${command.cooldown}s` : "\u2014"}
                    </TableCell>
                    <TableCell>
                      <Switch
                        aria-label={`${t("options.enabled")}: ${shownName(command)}`}
                        checked={command.enabled}
                        disabled={!canManage || updateCommand.isPending}
                        onCheckedChange={(enabled) =>
                          updateCommand.mutate(
                            { commandId: command.id, data: { enabled } },
                            {
                              onSuccess: () => toast.success(t(enabled ? "toast.toggleEnabled" : "toast.toggleDisabled")),
                              onError: failed("toast.toggleFailed"),
                            },
                          )
                        }
                      />
                    </TableCell>
                    {canManage && (
                      <TableCell className="text-end">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 hover:text-danger pointer-coarse:h-11 pointer-coarse:w-11"
                          onClick={() => setDeleting(command)}
                          disabled={deleteCommand.isPending}
                          title={t("common:actions.delete")}
                          aria-label={`${t("common:actions.delete")}: ${shownName(command)}`}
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
        </TabsContent>

        <TabsContent value="variables" className="mt-4 space-y-4">
          <p className="max-w-prose text-sm text-text-muted">{t("variables.description")}</p>
          <ListTable>
            <TableHeader>
              <TableRow>
                <TableHead>{t("variables.table.variable")}</TableHead>
                <TableHead>{t("variables.table.description")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {VARIABLES.map((name) => (
                <TableRow key={name}>
                  <TableCell className="font-mono text-accent">{`{${name}}`}</TableCell>
                  <TableCell className="w-full text-text-muted">{describe(t(`variables.entries.${name}`))}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </ListTable>
        </TabsContent>
      </Tabs>

      <PanelPresence>
        {editing && (
          <CommandEditor
            key={editing === "new" ? "new" : editing.id}
            guildId={guildId}
            command={editing === "new" ? null : editing}
            readOnly={!canManage}
            onClose={() => setEditing(null)}
          />
        )}
      </PanelPresence>
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => { if (!open) setDeleting(null); }}
        title={deleting ? `${t("common:actions.delete")}: ${shownName(deleting)}` : ""}
        description={t("confirmDelete")}
        confirmLabel={t("common:actions.delete")}
        destructive
        onConfirm={() => {
          if (!deleting) return;
          deleteCommand.mutate(deleting.id, {
            onSuccess: () => toast.success(t("toast.deleted")),
            onError: failed("toast.deleteFailed"),
          });
        }}
      />
    </div>
  );
}
