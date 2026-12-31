import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { ChannelName } from "../../../shared/components/ChannelName";
import { ConfirmDialog } from "../../../shared/components/ConfirmDialog";
import { EmptyState } from "../../../shared/components/EmptyState";
import { Icon } from "../../../shared/components/Icon";
import { ListTable } from "../../../shared/components/ListTable";
import { LoadError } from "../../../shared/components/LoadError";
import { ApiError } from "../../../shared/lib/client";
import { toastOutcome } from "../../../shared/lib/toastOutcome";
import { Badge } from "../../../shared/ui/badge";
import { Button } from "../../../shared/ui/button";
import { DiscordSelect } from "../../../shared/ui/discord-select";
import { Input } from "../../../shared/ui/input";
import { Label } from "../../../shared/ui/label";
import { TableSkeleton } from "../../../shared/ui/skeletons";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "../../../shared/ui/table";
import {
  useCreateTicketPanel,
  useDeleteTicketPanel,
  useSendTicketPanel,
  useTicketPanels,
} from "../hooks/useTickets";

/** The messages in Discord whose buttons open a ticket. */
export function TicketPanels({ guildId }: { guildId: string }) {
  const { t } = useTranslation(["tickets", "common", "roles"]);
  const { data: panels, isLoading, error, refetch } = useTicketPanels(guildId);
  const createPanel = useCreateTicketPanel(guildId);
  const deletePanel = useDeleteTicketPanel(guildId);
  const sendPanel = useSendTicketPanel(guildId);

  const [name, setName] = useState("");
  const [channel, setChannel] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  function handleCreate() {
    if (!name.trim() || !channel) {
      toast.error(t("toast.panelCreateFailed"));
      return;
    }
    createPanel.mutate(
      {
        channelId: channel,
        name: name.trim(),
        categories: [{ name: "general", label: t("panelBuilder.openTicket") }],
      },
      {
        onSuccess: () => {
          toast.success(t("toast.panelCreated"));
          setName("");
          setChannel(null);
        },
        onError: (err) => toast.error(err instanceof ApiError ? err.message : t("toast.panelCreateFailed")),
      },
    );
  }

  function handleDelete() {
    if (deletingId === null) return;
    deletePanel.mutate(deletingId, {
      onSuccess: () => toast.success(t("toast.ticketDeleted")),
      onError: (err) => toast.error(err instanceof ApiError ? err.message : t("toast.ticketDeleteFailed")),
    });
    setDeletingId(null);
  }

  function handleSend(panelId: number) {
    sendPanel.mutate(panelId, {
      onSuccess: (done) => toastOutcome(t("toast.panelDeployed"), done),
      onError: (err) => toast.error(err instanceof ApiError ? err.message : t("toast.panelDeployFailed")),
    });
  }

  if (isLoading) return <TableSkeleton />;
  if (!panels) return <LoadError error={error} onRetry={() => void refetch()} />;

  return (
    <div className="space-y-4">
      {panels.length === 0 ? (
        <EmptyState icon="dashboard" title={t("empty.panels")} />
      ) : (
        <ListTable>
          <TableHeader>
            <TableRow>
              <TableHead>{t("common:labels.name")}</TableHead>
              <TableHead>{t("common:labels.channel")}</TableHead>
              <TableHead className="hidden md:table-cell">{t("panelBuilder.category")}</TableHead>
              <TableHead>{t("common:labels.status")}</TableHead>
              <TableHead>
                <span className="sr-only">{t("panelBuilder.deploy")}</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {panels.map((panel) => (
              <TableRow key={panel.id}>
                <TableCell className="font-medium">{panel.name}</TableCell>
                <TableCell>
                  <ChannelName guildId={guildId} id={panel.channelId} />
                </TableCell>
                <TableCell className="hidden md:table-cell">
                  <div className="flex flex-wrap gap-1">
                    {panel.categories.map((category) => (
                      <Badge key={category.name} variant="secondary">
                        {category.emoji ? `${category.emoji} ` : ""}
                        {category.label}
                      </Badge>
                    ))}
                  </div>
                </TableCell>
                <TableCell>
                  <Badge variant={panel.messageId ? "success" : "outline"}>
                    {t(panel.messageId ? "roles:status.deployed" : "roles:status.draft")}
                  </Badge>
                </TableCell>
                <TableCell>
                  <div className="flex justify-end gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 pointer-coarse:h-11 pointer-coarse:w-11"
                      onClick={() => handleSend(panel.id)}
                      disabled={sendPanel.isPending}
                      title={t("panelBuilder.deploy")}
                      aria-label={`${t("panelBuilder.deploy")}: ${panel.name}`}
                    >
                      <Icon name="send" size={16} />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 hover:text-danger pointer-coarse:h-11 pointer-coarse:w-11"
                      onClick={() => setDeletingId(panel.id)}
                      disabled={deletePanel.isPending}
                      title={t("actions.delete")}
                      aria-label={`${t("actions.delete")}: ${panel.name}`}
                    >
                      <Icon name="delete" size={16} />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </ListTable>
      )}

      <div className="space-y-3 rounded-lg bg-surface-container p-5 glass-edge">
        <h2 className="text-sm font-semibold">{t("panelBuilder.create")}</h2>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div>
            <Label htmlFor="panel-name">{t("panelBuilder.title")}</Label>
            <Input
              id="panel-name"
              value={name}
              maxLength={50}
              onChange={(e) => setName(e.target.value)}
              className="sm:w-56"
            />
          </div>
          <div className="sm:w-56">
            <Label htmlFor="panel-channel">{t("panelBuilder.channel")}</Label>
            <DiscordSelect id="panel-channel" guildId={guildId} type="text" value={channel} onValueChange={setChannel} />
          </div>
          <Button onClick={handleCreate} disabled={createPanel.isPending}>
            {t("panelBuilder.create")}
          </Button>
        </div>
      </div>

      <ConfirmDialog
        open={deletingId !== null}
        onOpenChange={(open) => { if (!open) setDeletingId(null); }}
        title={t("common:confirm.deleteTitle")}
        description={t("common:confirm.deleteMessage")}
        confirmLabel={t("actions.delete")}
        destructive
        onConfirm={handleDelete}
      />
    </div>
  );
}
