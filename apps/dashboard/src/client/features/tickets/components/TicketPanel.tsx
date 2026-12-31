import { useTranslation } from "react-i18next";
import { ChannelName } from "../../../shared/components/ChannelName";
import { DetailPanel, Fact, Facts, FullText } from "../../../shared/components/DetailPanel";
import { Icon } from "../../../shared/components/Icon";
import { MemberName } from "../../../shared/components/MemberName";
import { discordLink } from "../../../shared/lib/discordLinks";
import { formatDateTime } from "../../../shared/lib/format";
import type { GuildMember, TicketItem } from "../../../shared/lib/schemas";
import { Badge, type BadgeProps } from "../../../shared/ui/badge";
import { Button } from "../../../shared/ui/button";

const STATUS_BADGES: Record<string, BadgeProps["variant"]> = {
  open: "success",
  claimed: "default",
  closed: "secondary",
};

export function TicketStatus({ status }: { status: string }) {
  const { t } = useTranslation("tickets");
  return <Badge variant={STATUS_BADGES[status] ?? "secondary"}>{t(`statuses.${status}`)}</Badge>;
}

interface TicketPanelProps {
  guildId: string;
  /** Undefined while closed. */
  ticket: TicketItem | undefined;
  tickets: TicketItem[];
  people: ReadonlyMap<string, GuildMember>;
  canClose: boolean;
  onOpen: (ticket: TicketItem) => void;
  onClose: () => void;
  onCloseTicket: (ticket: TicketItem) => void;
}

/** What the member asked for, and the way to the conversation itself. */
export function TicketPanel({
  guildId,
  ticket: open,
  tickets,
  people,
  canClose,
  onOpen,
  onClose,
  onCloseTicket,
}: TicketPanelProps) {
  const { t } = useTranslation(["tickets", "common", "moderation"]);

  return (
    <DetailPanel
      item={open}
      items={tickets}
      onOpen={onOpen}
      onClose={onClose}
      title={(ticket) => t("details", { id: ticket.id })}
      footer={(ticket) => {
        const closed = ticket.status === "closed";
        const link = closed ? ticket.transcriptUrl : discordLink(guildId, ticket.channelId);
        if (!link && (closed || !canClose)) return null;
        return (
          <>
            {link && (
              <Button asChild size="sm" className="pointer-coarse:h-11">
                <a href={link} target="_blank" rel="noopener noreferrer">
                  {t("common:actions.openInDiscord")}
                </a>
              </Button>
            )}
            {!closed && canClose && (
              <Button
                variant="ghost"
                size="sm"
                className="text-danger hover:text-danger pointer-coarse:h-11"
                onClick={() => onCloseTicket(ticket)}
              >
                <Icon name="close" size={16} />
                {t("actions.close")}
              </Button>
            )}
          </>
        );
      }}
    >
      {(ticket) => {
        const answers = Object.entries(ticket.formResponses);
        return (
          <>
            <TicketStatus status={ticket.status} />
            <Facts>
              <Fact label={t("table.user")}>
                <MemberName guildId={guildId} id={ticket.userId} people={people} showId />
              </Fact>
              {ticket.categoryName && <Fact label={t("table.subject")}>{ticket.categoryName}</Fact>}
              {ticket.claimedBy && (
                <Fact label={t("table.assignee")}>
                  <MemberName guildId={guildId} id={ticket.claimedBy} people={people} />
                </Fact>
              )}
              {ticket.status !== "closed" && (
                <Fact label={t("common:labels.channel")}>
                  <ChannelName guildId={guildId} id={ticket.channelId} />
                </Fact>
              )}
              <Fact label={t("table.created")}>{formatDateTime(ticket.createdAt)}</Fact>
              {ticket.closedAt && <Fact label={t("statuses.closed")}>{formatDateTime(ticket.closedAt)}</Fact>}
              {ticket.closeReason && (
                <Fact label={t("moderation:table.reason")}>
                  <FullText>{ticket.closeReason}</FullText>
                </Fact>
              )}
            </Facts>
            {answers.length > 0 && (
              <div className="border-t border-border pt-4">
                <Facts>
                  {answers.map(([question, answer]) => (
                    <Fact key={question} label={question}>
                      <FullText>{answer || "\u2014"}</FullText>
                    </Fact>
                  ))}
                </Facts>
              </div>
            )}
          </>
        );
      }}
    </DetailPanel>
  );
}
