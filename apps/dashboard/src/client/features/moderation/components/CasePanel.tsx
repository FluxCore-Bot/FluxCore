import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { DetailPanel, Fact, Facts, FullText } from "../../../shared/components/DetailPanel";
import { DiscordUser } from "../../../shared/components/DiscordUser";
import { Icon } from "../../../shared/components/Icon";
import { formatDateTime } from "../../../shared/lib/format";
import type { GuildMember, ModCase } from "../../../shared/lib/schemas";
import { Button } from "../../../shared/ui/button";
import { formatDuration } from "../lib/caseStatus";
import { Action } from "./CaseRow";

interface CasePanelProps {
  guildId: string;
  /** The case to show, or undefined when the panel is closed. */
  modCase: ModCase | undefined;
  /** The cases in the list, for going through them one by one. */
  cases: ModCase[];
  people: ReadonlyMap<string, GuildMember>;
  canManage: boolean;
  onOpen: (modCase: ModCase) => void;
  onClose: () => void;
  onEdit: (modCase: ModCase) => void;
  onDelete: (modCase: ModCase) => void;
}

/** Everything on record about one case, beside the list it came from. */
export function CasePanel({
  guildId,
  modCase,
  cases,
  people,
  canManage,
  onOpen,
  onClose,
  onEdit,
  onDelete,
}: CasePanelProps) {
  const { t, i18n } = useTranslation("moderation");

  return (
    <DetailPanel
      item={modCase}
      items={cases}
      onOpen={onOpen}
      onClose={onClose}
      title={(shown) => t("details", { id: shown.number })}
      footer={(shown) =>
        canManage && (
          <>
            <Button variant="secondary" size="sm" className="pointer-coarse:h-11" onClick={() => onEdit(shown)}>
              <Icon name="edit" size={16} />
              {t("editReason")}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="text-danger hover:text-danger pointer-coarse:h-11"
              onClick={() => onDelete(shown)}
            >
              <Icon name="delete" size={16} />
              {t("deleteCase")}
            </Button>
          </>
        )
      }
    >
      {(shown) => (
        <>
          <Action modCase={shown} />
          <Facts>
            <Fact label={t("table.reason")}>
              <FullText>
                {shown.reason ?? <span className="text-text-muted">{t("table.noReason")}</span>}
              </FullText>
            </Fact>
            <Fact label={t("table.target")}>
              <DiscordUser id={shown.targetId} user={people.get(shown.targetId)} showId />
              <Link
                to="/guild/$guildId/members/$userId"
                params={{ guildId, userId: shown.targetId }}
                className="mt-2 inline-flex items-center gap-2 text-accent pointer-coarse:py-2"
              >
                <Icon name="description" size={16} />
                {t("common:history.title")}
              </Link>
            </Fact>
            <Fact label={t("table.moderator")}>
              <DiscordUser id={shown.moderatorId} user={people.get(shown.moderatorId)} />
            </Fact>
            <Fact label={t("table.date")}>{formatDateTime(shown.createdAt)}</Fact>
            {shown.duration !== null && (
              <Fact label={t("common:labels.duration")}>{formatDuration(shown.duration, i18n.language)}</Fact>
            )}
            {shown.expiresAt && <Fact label={t("deleteDialog.expires")}>{formatDateTime(shown.expiresAt)}</Fact>}
          </Facts>
          {shown.edits.length > 0 && (
            <ul className="space-y-3 border-t border-border pt-4">
              {shown.edits.map((edit) => (
                <li key={edit.id}>
                  <p>
                    {t("edited", { name: people.get(edit.editorId)?.displayName ?? edit.editorId })}
                    <time dateTime={edit.createdAt} className="ms-2 text-text-muted">
                      {formatDateTime(edit.createdAt)}
                    </time>
                  </p>
                  <p className="mt-1 text-text-muted">
                    {t("previousReason")}:{" "}
                    <bdi className="whitespace-pre-wrap wrap-break-word">
                      {edit.previousReason ?? t("table.noReason")}
                    </bdi>
                  </p>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </DetailPanel>
  );
}
