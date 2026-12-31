import { useState } from "react";
import { useParams } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { toastOutcome } from "../../../shared/lib/toastOutcome";
import { ApiError } from "../../../shared/lib/client";
import { TicketDetailsDialog } from "../../../features/tickets/components/TicketDetailsDialog";
import { TicketSettingsForm } from "../../../features/tickets/components/TicketSettingsForm";
import { ChannelName } from "../../../shared/components/ChannelName";
import { MemberName } from "../../../shared/components/MemberName";
import { usePeople } from "../../../shared/hooks/usePeople";
import type { TicketItem } from "../../../shared/lib/schemas";
import { ConfirmDialog } from "../../../shared/components/ConfirmDialog";
import { EmptyState } from "../../../shared/components/EmptyState";
import { LoadError } from "../../../shared/components/LoadError";
import { PageHeader } from "../../../shared/components/PageHeader";
import {
  useTickets,
  useCloseTicket,
  useTicketPanels,
  useCreateTicketPanel,
  useDeleteTicketPanel,
  useSendTicketPanel,
  useTicketSettings,
} from "../../../features/tickets/hooks/useTickets";
import { Button } from "../../../shared/ui/button";
import { Input } from "../../../shared/ui/input";
import { Label } from "../../../shared/ui/label";
import { Card } from "../../../shared/ui/card";
import { Badge } from "../../../shared/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../../../shared/ui/table";
import { Separator } from "../../../shared/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../../shared/ui/tabs";
import { Icon } from "../../../shared/components/Icon";
import { StatsCard } from "../../../shared/components/StatsCard";
import { PageSkeleton, TableSkeleton, FormSkeleton } from "../../../shared/ui/skeletons";
import { DiscordSelect } from "../../../shared/ui/discord-select";
import { Ticket, FolderOpen, UserCheck, LayoutGrid } from "lucide-react";
import { formatDate } from "../../../shared/lib/format";

function statusColor(status: string) {
  switch (status) {
    case "open":
      return "default";
    case "claimed":
      return "secondary";
    case "closed":
      return "outline";
    default:
      return "default";
  }
}

export function TicketsPage() {
  const { guildId } = useParams({ from: "/guild/$guildId" });
  const { t } = useTranslation("tickets");
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState<string>("");

  // Tickets
  const { data: ticketData, isLoading: ticketsLoading } = useTickets(guildId, {
    page,
    limit: 20,
    status: statusFilter || undefined,
  });
  const closeTicketMutation = useCloseTicket(guildId);

  // Panels
  const { data: panels, isLoading: panelsLoading, error: panelsError, refetch: refetchPanels } = useTicketPanels(guildId);
  const createPanel = useCreateTicketPanel(guildId);
  const deletePanel = useDeleteTicketPanel(guildId);
  const sendPanel = useSendTicketPanel(guildId);

  // Settings
  const { data: settings, isLoading: settingsLoading, error: settingsError, refetch: refetchSettings } = useTicketSettings(guildId);

  // Panel form state
  const [newPanelName, setNewPanelName] = useState("");
  const [newPanelChannel, setNewPanelChannel] = useState<string | null>(null);

  // Confirmation dialog state
  const [viewing, setViewing] = useState<TicketItem | null>(null);
  const [closing, setClosing] = useState<TicketItem | null>(null);
  const people = usePeople(
    guildId,
    (ticketData?.tickets ?? []).flatMap((ticket) => [ticket.userId, ticket.claimedBy]),
  );
  const [deletePanelConfirmId, setDeletePanelConfirmId] = useState<number | null>(null);

  const totalPages = ticketData ? Math.max(1, Math.ceil(ticketData.total / 20)) : 1;

  const counts = ticketData?.counts;

  function handleCloseTicket(ticketId: number) {
    closeTicketMutation.mutate(ticketId, {
      onSuccess: () => toast.success(t("toast.ticketClosed")),
      onError: (err) =>
        toast.error(err instanceof ApiError ? err.message : t("toast.ticketCloseFailed")),
    });
  }

  function handleCreatePanel() {
    if (!newPanelName.trim() || !newPanelChannel) {
      toast.error(t("toast.panelCreateFailed"));
      return;
    }
    createPanel.mutate(
      {
        channelId: newPanelChannel,
        name: newPanelName.trim(),
        categories: [{ name: "general", label: t("panelBuilder.openTicket") }],
      },
      {
        onSuccess: () => {
          toast.success(t("toast.panelCreated"));
          setNewPanelName("");
          setNewPanelChannel(null);
        },
        onError: (err) =>
          toast.error(err instanceof ApiError ? err.message : t("toast.panelCreateFailed")),
      },
    );
  }

  function handleDeletePanel(panelId: number) {
    deletePanel.mutate(panelId, {
      onSuccess: () => toast.success(t("toast.ticketDeleted")),
      onError: (err) =>
        toast.error(err instanceof ApiError ? err.message : t("toast.ticketDeleteFailed")),
    });
  }

  function handleSendPanel(panelId: number) {
    sendPanel.mutate(panelId, {
      onSuccess: (done) => toastOutcome(t("toast.panelDeployed"), done),
      onError: (err) =>
        toast.error(err instanceof ApiError ? err.message : t("toast.panelDeployFailed")),
    });
  }

  if (ticketsLoading && panelsLoading && settingsLoading) {
    return <PageSkeleton stats={4} tabCount={3} content="table" />;
  }

  return (
    <div className="space-y-8">
      <PageHeader
        title={t("title")}
        subtitle={t("subtitle")}
      />

      {/* Stats */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
        <StatsCard
          label={t("stats.totalTickets")}
          value={ticketsLoading ? "..." : counts?.total ?? "\u2014"}
          icon={Ticket}
          accent="primary"
        />
        <StatsCard
          label={t("stats.open")}
          value={ticketsLoading ? "..." : counts?.open ?? "\u2014"}
          icon={FolderOpen}
          accent="success"
        />
        <StatsCard
          label={t("stats.claimed")}
          value={ticketsLoading ? "..." : counts?.claimed ?? "\u2014"}
          icon={UserCheck}
          accent="warning"
        />
        <StatsCard
          label={t("stats.panels")}
          value={panelsLoading ? "..." : panels?.length ?? "\u2014"}
          icon={LayoutGrid}
          accent="secondary"
        />
      </div>

      <Tabs defaultValue="tickets">
        <TabsList>
          <TabsTrigger value="tickets">{t("tabs.activeTickets")}</TabsTrigger>
          <TabsTrigger value="panels">{t("tabs.panelBuilder")}</TabsTrigger>
          <TabsTrigger value="settings">{t("tabs.settings")}</TabsTrigger>
        </TabsList>

        {/* Active Tickets */}
        <TabsContent value="tickets">
          <Card className="bg-surface-container p-6 glass-edge">
            <div className="mb-4 flex items-center gap-3">
              <Label>{t("common:actions.filter")}:</Label>
              <div className="flex gap-2">
                {["", "open", "claimed", "closed"].map((s) => (
                  <Button
                    key={s}
                    variant={statusFilter === s ? "default" : "outline"}
                    size="sm"
                    aria-pressed={statusFilter === s}
                    onClick={() => {
                      setStatusFilter(s);
                      setPage(1);
                    }}
                  >
                    {s ? t(`statuses.${s}`) : t("common:labels.all")}
                  </Button>
                ))}
              </div>
            </div>

            {ticketsLoading ? (
              <TableSkeleton />
            ) : ticketData && ticketData.tickets.length > 0 ? (
              <>
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-16">#</TableHead>
                        <TableHead>{t("table.user")}</TableHead>
                        <TableHead>{t("table.subject")}</TableHead>
                        <TableHead>{t("table.status")}</TableHead>
                        <TableHead>{t("table.assignee")}</TableHead>
                        <TableHead>{t("table.created")}</TableHead>
                        <TableHead className="w-16" />
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {ticketData.tickets.map((ticket) => (
                        <TableRow key={ticket.id}>
                          <TableCell>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="font-mono"
                              aria-label={t("details", { id: ticket.id })}
                              onClick={() => setViewing(ticket)}
                            >
                              #{ticket.id}
                            </Button>
                          </TableCell>
                          <TableCell>
                            <MemberName guildId={guildId} id={ticket.userId} people={people} />
                          </TableCell>
                          <TableCell>{ticket.categoryName || "--"}</TableCell>
                          <TableCell>
                            <Badge variant={statusColor(ticket.status)}>
                              {t(`statuses.${ticket.status}`)}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            {ticket.claimedBy ? (
                              <MemberName guildId={guildId} id={ticket.claimedBy} people={people} />
                            ) : (
                              "\u2014"
                            )}
                          </TableCell>
                          <TableCell className="text-xs">
                            {formatDate(ticket.createdAt)}
                          </TableCell>
                          <TableCell>
                            {ticket.status !== "closed" && (
                              <Button
                                variant="ghost"
                                size="sm"
                                aria-label={t("closeTitle", { id: ticket.id })}
                                onClick={() => setClosing(ticket)}
                                disabled={closeTicketMutation.isPending}
                              >
                                <Icon name="close" size={16} className="text-danger" />
                              </Button>
                            )}
                            {ticket.transcriptUrl && (
                              <a
                                href={ticket.transcriptUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label={t("settings.transcriptChannel")}
                                className="ms-1 text-primary hover:underline"
                              >
                                <Icon name="description" size={16} />
                              </a>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>

                {totalPages > 1 && (
                  <div className="mt-4 flex items-center justify-between">
                    <p className="text-sm text-text-muted">
                      {t("common:pagination.showingPage", { page, total: totalPages, count: ticketData.total })}
                    </p>
                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                        disabled={page <= 1}
                      >
                        {t("common:actions.back")}
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                        disabled={page >= totalPages}
                      >
                        {t("common:actions.next")}
                      </Button>
                    </div>
                  </div>
                )}
              </>
            ) : (
              <EmptyState
                icon="confirmation_number"
                title={t("empty.tickets")}
                description={t("subtitle")}
              />
            )}
          </Card>
        </TabsContent>

        {/* Panel Builder */}
        <TabsContent value="panels">
          <Card className="bg-surface-container p-6 glass-edge">
            <h3 className="mb-4 font-label text-lg font-semibold">{t("tabs.panelBuilder")}</h3>
            <p className="mb-4 text-sm text-text-muted">
              {t("empty.panels")}
            </p>

            {panelsLoading ? (
              <TableSkeleton />
            ) : !panels ? (
              <LoadError error={panelsError} onRetry={() => void refetchPanels()} />
            ) : panels.length > 0 ? (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t("common:labels.name")}</TableHead>
                      <TableHead>{t("common:labels.channel")}</TableHead>
                      <TableHead>{t("panelBuilder.category")}</TableHead>
                      <TableHead>{t("common:labels.status")}</TableHead>
                      <TableHead className="w-24" />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {panels.map((panel) => (
                      <TableRow key={panel.id}>
                        <TableCell className="font-medium">{panel.name}</TableCell>
                        <TableCell>
                            <ChannelName guildId={guildId} id={panel.channelId} />
                          </TableCell>
                        <TableCell>
                          {panel.categories.map((c) => (
                            <Badge key={c.name} variant="secondary" className="me-1">
                              {c.emoji ? `${c.emoji} ` : ""}{c.label}
                            </Badge>
                          ))}
                        </TableCell>
                        <TableCell>
                          {panel.messageId ? (
                            <Badge variant="default">{t("panelBuilder.deploy")}</Badge>
                          ) : (
                            <Badge variant="outline">{t("common:labels.default")}</Badge>
                          )}
                        </TableCell>
                        <TableCell className="flex gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleSendPanel(panel.id)}
                            disabled={sendPanel.isPending}
                            title={t("panelBuilder.deploy")}
                            aria-label={t("panelBuilder.deploy")}
                          >
                            <Icon name="send" size={16} />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            aria-label={t("actions.delete")}
                            onClick={() => setDeletePanelConfirmId(panel.id)}
                            disabled={deletePanel.isPending}
                          >
                            <Icon name="delete" size={16} className="text-danger" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            ) : (
              <EmptyState
                icon="dashboard"
                title={t("empty.panels")}
                description={t("panelBuilder.create")}
              />
            )}

            {panels && (
              <>
                <Separator className="my-6" />

                <h4 className="mb-3 font-label text-sm font-semibold">{t("panelBuilder.create")}</h4>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                  <div>
                    <Label htmlFor="panel-name">{t("panelBuilder.title")}</Label>
                    <Input
                      id="panel-name"
                      placeholder={t("panelBuilder.title")}
                      value={newPanelName}
                      onChange={(e) => setNewPanelName(e.target.value)}
                      className="w-48"
                    />
                  </div>
                  <div>
                    <Label htmlFor="panel-channel">{t("panelBuilder.channel")}</Label>
                    <DiscordSelect id="panel-channel"
                      guildId={guildId}
                      type="text"
                      value={newPanelChannel}
                      onValueChange={setNewPanelChannel}
                      placeholder={t("panelBuilder.channel")}
                    />
                  </div>
                  <Button onClick={handleCreatePanel} disabled={createPanel.isPending}>
                    {t("panelBuilder.create")}
                  </Button>
                </div>
              </>
            )}
          </Card>
        </TabsContent>

        {/* Settings */}
        <TabsContent value="settings">
          <Card className="bg-surface-container p-6 glass-edge">
            <h3 className="mb-4 font-label text-lg font-semibold">{t("tabs.settings")}</h3>

            {settingsLoading ? (
              <FormSkeleton />
            ) : settings ? (
              <TicketSettingsForm guildId={guildId} settings={settings} />
            ) : (
              <LoadError error={settingsError} onRetry={() => void refetchSettings()} />
            )}
          </Card>
        </TabsContent>
      </Tabs>

      <TicketDetailsDialog
        guildId={guildId}
        ticket={viewing}
        people={people}
        onClose={() => setViewing(null)}
      />
      <ConfirmDialog
        open={closing !== null}
        onOpenChange={(open) => { if (!open) setClosing(null); }}
        title={t("closeTitle", { id: closing?.id })}
        description={
          closing
            ? `${people.get(closing.userId)?.displayName ?? closing.userId}\n\n${t("closeDesc")}`
            : ""
        }
        confirmLabel={t("actions.close")}
        destructive
        onConfirm={() => {
          if (closing) handleCloseTicket(closing.id);
        }}
      />

      {/* Delete Panel Confirmation */}
      <ConfirmDialog
        open={deletePanelConfirmId !== null}
        onOpenChange={(open) => { if (!open) setDeletePanelConfirmId(null); }}
        title={t("common:confirm.deleteTitle")}
        description={t("common:confirm.deleteMessage")}
        confirmLabel={t("actions.delete")}
        destructive
        onConfirm={() => {
          if (deletePanelConfirmId !== null) handleDeletePanel(deletePanelConfirmId);
          setDeletePanelConfirmId(null);
        }}
      />
    </div>
  );
}
