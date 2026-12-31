import { useTranslation } from "react-i18next";
import { ChannelName } from "../../../shared/components/ChannelName";
import { MemberName } from "../../../shared/components/MemberName";
import { discordLink } from "../../../shared/lib/discordLinks";
import type { GuildMember, TicketItem } from "../../../shared/lib/schemas";
import { Button } from "../../../shared/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "../../../shared/ui/dialog";

interface TicketDetailsDialogProps {
  guildId: string;
  /** Null while closed. */
  ticket: TicketItem | null;
  people: ReadonlyMap<string, GuildMember>;
  onClose: () => void;
}

/** What the member asked for, and the way to the conversation itself. */
export function TicketDetailsDialog({ guildId, ticket, people, onClose }: TicketDetailsDialogProps) {
  const { t, i18n } = useTranslation(["tickets", "common", "moderation"]);
  if (!ticket) return null;

  const time = (iso: string) =>
    new Date(iso).toLocaleString(i18n.language, { dateStyle: "medium", timeStyle: "short" });
  const answers = Object.entries(ticket.formResponses);
  const link = ticket.status === "closed" ? ticket.transcriptUrl : discordLink(guildId, ticket.channelId);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("details", { id: ticket.id })}</DialogTitle>
          <DialogDescription>
            {[ticket.categoryName, t(`statuses.${ticket.status}`), time(ticket.createdAt)]
              .filter(Boolean)
              .join(" \u00b7 ")}
          </DialogDescription>
        </DialogHeader>
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-3 text-sm">
          <dt className="text-text-muted">{t("table.user")}</dt>
          <dd>
            <MemberName guildId={guildId} id={ticket.userId} people={people} showId />
          </dd>
          {ticket.claimedBy && (
            <>
              <dt className="text-text-muted">{t("table.assignee")}</dt>
              <dd>
                <MemberName guildId={guildId} id={ticket.claimedBy} people={people} />
              </dd>
            </>
          )}
          {ticket.status !== "closed" && (
            <>
              <dt className="text-text-muted">{t("common:labels.channel")}</dt>
              <dd>
                <ChannelName guildId={guildId} id={ticket.channelId} />
              </dd>
            </>
          )}
          {ticket.closedAt && (
            <>
              <dt className="text-text-muted">{t("statuses.closed")}</dt>
              <dd>{time(ticket.closedAt)}</dd>
            </>
          )}
          {ticket.closeReason && (
            <>
              <dt className="text-text-muted">{t("moderation:table.reason")}</dt>
              <dd dir="auto" className="whitespace-pre-wrap wrap-break-word">
                {ticket.closeReason}
              </dd>
            </>
          )}
        </dl>
        {answers.length > 0 && (
          <dl className="space-y-4 border-t border-border pt-4 text-sm">
            {answers.map(([question, answer]) => (
              <div key={question}>
                <dt className="text-text-muted">{question}</dt>
                <dd dir="auto" className="mt-1 whitespace-pre-wrap wrap-break-word">
                  {answer || "\u2014"}
                </dd>
              </div>
            ))}
          </dl>
        )}
        {link && (
          <Button asChild className="justify-self-start">
            <a href={link} target="_blank" rel="noopener noreferrer">
              {t("common:actions.openInDiscord")}
            </a>
          </Button>
        )}
      </DialogContent>
    </Dialog>
  );
}
