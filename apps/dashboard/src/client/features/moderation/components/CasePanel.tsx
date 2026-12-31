import { useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { DiscordUser } from "../../../shared/components/DiscordUser";
import { Icon } from "../../../shared/components/Icon";
import { useMediaQuery } from "../../../shared/hooks/useMediaQuery";
import { formatDateTime } from "../../../shared/lib/format";
import type { GuildMember, ModCase } from "../../../shared/lib/schemas";
import { Button } from "../../../shared/ui/button";
import { Sheet } from "../../../shared/ui/sheet";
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
  const covers = useMediaQuery("(max-width: 1023px)");
  // Keep the case on screen while the panel closes.
  const [shown, setShown] = useState(modCase);
  if (modCase && modCase !== shown) setShown(modCase);
  if (!shown) return null;

  const position = cases.findIndex((other) => other.id === shown.id);
  const step = (label: string, icon: string, target: ModCase | undefined) => (
    <Button
      variant="ghost"
      size="icon"
      className="pointer-coarse:h-11 pointer-coarse:w-11"
      aria-label={label}
      disabled={!target}
      onClick={() => target && onOpen(target)}
    >
      <Icon name={icon} size={18} />
    </Button>
  );

  return (
    <Sheet
      open={modCase !== undefined}
      onClose={onClose}
      modal={covers}
      title={t("details", { id: shown.number })}
      controls={
        <>
          {step(t("pagination.previous"), "expand_less", cases[position - 1])}
          {step(t("pagination.next"), "expand_more", position < 0 ? undefined : cases[position + 1])}
        </>
      }
      footer={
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
      <div className="space-y-6 text-sm">
        <Action modCase={shown} />
        <dl className="space-y-4">
          <Fact label={t("table.reason")}>
            <p dir="auto" className="whitespace-pre-wrap wrap-break-word">
              {shown.reason ?? <span className="text-text-muted">{t("table.noReason")}</span>}
            </p>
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
        </dl>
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
      </div>
    </Sheet>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="mb-1 text-xs font-medium text-text-muted">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}
