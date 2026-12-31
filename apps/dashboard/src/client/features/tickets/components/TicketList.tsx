import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { usePermissions } from "../../permissions/hooks/usePermissions";
import { ConfirmDialog } from "../../../shared/components/ConfirmDialog";
import { EmptyState } from "../../../shared/components/EmptyState";
import { Icon } from "../../../shared/components/Icon";
import { ListRow, ListTable, OpenButton } from "../../../shared/components/ListTable";
import { MemberName } from "../../../shared/components/MemberName";
import { Pagination } from "../../../shared/components/Pagination";
import { usePeople } from "../../../shared/hooks/usePeople";
import { ApiError } from "../../../shared/lib/client";
import { formatDate } from "../../../shared/lib/format";
import type { TicketItem } from "../../../shared/lib/schemas";
import { Button } from "../../../shared/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../../shared/ui/select";
import { TableSkeleton } from "../../../shared/ui/skeletons";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "../../../shared/ui/table";
import { useCloseTicket, useTickets } from "../hooks/useTickets";
import { TicketPanel, TicketStatus } from "./TicketPanel";

const STATUSES = ["open", "claimed", "closed"];

export const TICKETS_PER_PAGE = 20;

interface TicketListProps {
  guildId: string;
  /** Status to show, or "" for all. */
  status: string;
  page: number;
  onStatus: (status: string) => void;
  onPage: (page: number) => void;
}

export function TicketList({ guildId, status, page, onStatus, onPage }: TicketListProps) {
  const { t } = useTranslation(["tickets", "common"]);
  const canClose = usePermissions(guildId).can("tickets.list.manage");
  const { data, isLoading } = useTickets(guildId, {
    page,
    limit: TICKETS_PER_PAGE,
    status: status || undefined,
  });
  const closeTicket = useCloseTicket(guildId);
  const [openId, setOpenId] = useState<number>();
  const [closing, setClosing] = useState<TicketItem | null>(null);

  const tickets = data?.tickets ?? [];
  const people = usePeople(guildId, tickets.flatMap((ticket) => [ticket.userId, ticket.claimedBy]));
  const totalPages = data ? Math.max(1, Math.ceil(data.total / TICKETS_PER_PAGE)) : 1;

  function confirmClose() {
    if (!closing) return;
    closeTicket.mutate(closing.id, {
      onSuccess: () => toast.success(t("toast.ticketClosed")),
      onError: (err) => toast.error(err instanceof ApiError ? err.message : t("toast.ticketCloseFailed")),
    });
  }

  return (
    <div className="space-y-4">
      <Select value={status || "all"} onValueChange={(value) => onStatus(value === "all" ? "" : value)}>
        <SelectTrigger className="w-full pointer-coarse:h-11 sm:w-40" aria-label={t("table.status")}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">{t("common:labels.all")}</SelectItem>
          {STATUSES.map((value) => (
            <SelectItem key={value} value={value}>
              {t(`statuses.${value}`)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {isLoading ? (
        <TableSkeleton />
      ) : tickets.length === 0 ? (
        <EmptyState
          icon="confirmation_number"
          title={status ? t("common:empty.noResults") : t("empty.tickets")}
          description={status ? undefined : t("subtitle")}
        />
      ) : (
        <ListTable>
          <TableHeader>
            <TableRow>
              <TableHead>{t("table.id")}</TableHead>
              <TableHead>{t("table.user")}</TableHead>
              <TableHead className="hidden md:table-cell">{t("table.subject")}</TableHead>
              <TableHead>{t("table.status")}</TableHead>
              <TableHead className="hidden md:table-cell">{t("table.assignee")}</TableHead>
              <TableHead className="hidden md:table-cell">{t("table.created")}</TableHead>
              <TableHead className="hidden md:table-cell">
                <span className="sr-only">{t("actions.close")}</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {tickets.map((ticket) => (
              <ListRow key={ticket.id} open={ticket.id === openId} onOpen={() => setOpenId(ticket.id)}>
                <TableCell>
                  <OpenButton
                    open={ticket.id === openId}
                    onOpen={() => setOpenId(ticket.id)}
                    label={t("details", { id: ticket.id })}
                  >
                    #{ticket.id}
                  </OpenButton>
                </TableCell>
                <TableCell>
                  <MemberName guildId={guildId} id={ticket.userId} people={people} />
                </TableCell>
                <TableCell className="hidden md:table-cell">{ticket.categoryName || "\u2014"}</TableCell>
                <TableCell>
                  <TicketStatus status={ticket.status} />
                </TableCell>
                <TableCell className="hidden md:table-cell">
                  {ticket.claimedBy ? (
                    <MemberName guildId={guildId} id={ticket.claimedBy} people={people} />
                  ) : (
                    <span className="text-text-muted">{"\u2014"}</span>
                  )}
                </TableCell>
                <TableCell className="hidden whitespace-nowrap text-text-muted md:table-cell">
                  {formatDate(ticket.createdAt)}
                </TableCell>
                <TableCell className="hidden text-end md:table-cell">
                  {ticket.status !== "closed" && canClose && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 hover:text-danger pointer-coarse:h-11 pointer-coarse:w-11"
                      title={t("actions.close")}
                      aria-label={t("closeTitle", { id: ticket.id })}
                      onClick={() => setClosing(ticket)}
                      disabled={closeTicket.isPending}
                    >
                      <Icon name="close" size={16} />
                    </Button>
                  )}
                </TableCell>
              </ListRow>
            ))}
          </TableBody>
        </ListTable>
      )}

      <Pagination page={page} totalPages={totalPages} onPage={onPage} />

      <TicketPanel
        guildId={guildId}
        ticket={tickets.find((ticket) => ticket.id === openId)}
        tickets={tickets}
        people={people}
        canClose={canClose}
        onOpen={(ticket) => setOpenId(ticket.id)}
        onClose={() => setOpenId(undefined)}
        onCloseTicket={setClosing}
      />
      <ConfirmDialog
        open={closing !== null}
        onOpenChange={(open) => { if (!open) setClosing(null); }}
        title={t("closeTitle", { id: closing?.id })}
        description={
          closing ? `${people.get(closing.userId)?.displayName ?? closing.userId}\n\n${t("closeDesc")}` : ""
        }
        confirmLabel={t("actions.close")}
        destructive
        onConfirm={confirmClose}
      />
    </div>
  );
}
