import { useState } from "react";
import { useTranslation } from "react-i18next";
import { DiscordUser } from "../../../shared/components/DiscordUser";
import { Icon } from "../../../shared/components/Icon";
import type { GuildMember, ModCase } from "../../../shared/lib/schemas";
import { Button } from "../../../shared/ui/button";
import { TableCell, TableRow } from "../../../shared/ui/table";
import { caseStatus, formatDuration, formatTimeUntil } from "../lib/caseStatus";

const ACTION_COLORS: Record<string, string> = {
  ban: "text-danger",
  tempban: "text-warning",
  kick: "text-warning",
  timeout: "text-warning",
  softban: "text-warning",
  warn: "text-warning",
  note: "text-text-muted",
};

interface CaseRowProps {
  modCase: ModCase;
  people: ReadonlyMap<string, GuildMember>;
  canManage: boolean;
  columns: number;
  onEdit: (modCase: ModCase) => void;
  onDelete: (modCase: ModCase) => void;
}

/** One case, expandable to its full reason and exact dates. */
export function CaseRow({ modCase, people, canManage, columns, onEdit, onDelete }: CaseRowProps) {
  const { t, i18n } = useTranslation("moderation");
  const [open, setOpen] = useState(false);
  const detailsId = `case-${modCase.id}-details`;
  const formatDate = (iso: string) =>
    new Date(iso).toLocaleString(i18n.language, { dateStyle: "medium", timeStyle: "short" });

  return (
    <>
      <TableRow>
        <TableCell className="px-3">
          <Button
            variant="ghost"
            size="sm"
            className="gap-1 px-2 font-mono text-text-muted"
            aria-expanded={open}
            aria-controls={open ? detailsId : undefined}
            aria-label={t("details", { id: modCase.id })}
            onClick={() => setOpen((o) => !o)}
          >
            <Icon
              name={open ? "expand_more" : "chevron_right"}
              size={16}
              className={open ? "" : "rtl:rotate-180"}
            />
            #{modCase.id}
          </Button>
        </TableCell>
        <TableCell className="px-3">
          <span className={`font-medium ${ACTION_COLORS[modCase.action] ?? "text-text"}`}>
            {t(`actions.${modCase.action}`, { defaultValue: modCase.action })}
          </span>
          <StatusLine modCase={modCase} />
        </TableCell>
        <TableCell className="px-3">
          <DiscordUser id={modCase.targetId} user={people.get(modCase.targetId)} showId />
        </TableCell>
        <TableCell className="px-3">
          <DiscordUser id={modCase.moderatorId} user={people.get(modCase.moderatorId)} />
        </TableCell>
        <TableCell className="w-full min-w-56 px-3 text-text-muted">
          <p dir="auto" className="line-clamp-2 wrap-break-word">
            {modCase.reason ?? t("table.noReason")}
          </p>
        </TableCell>
        <TableCell className="px-3 whitespace-nowrap text-text-muted">
          {new Date(modCase.createdAt).toLocaleDateString(i18n.language)}
        </TableCell>
        {canManage && (
          <TableCell className="px-3">
            <div className="flex gap-2">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => onEdit(modCase)}
                title={t("editReason")}
                aria-label={`${t("editReason")} #${modCase.id}`}
              >
                <Icon name="edit" size={16} />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => onDelete(modCase)}
                className="hover:text-danger"
                title={t("deleteCase")}
                aria-label={`${t("deleteCase")} #${modCase.id}`}
              >
                <Icon name="delete" size={16} />
              </Button>
            </div>
          </TableCell>
        )}
      </TableRow>
      {open && (
        <TableRow id={detailsId} className="bg-surface-low hover:bg-surface-low">
          <TableCell colSpan={columns} className="px-5">
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-2 text-sm">
              <dt className="text-text-muted">{t("table.reason")}</dt>
              <dd dir="auto" className="max-w-prose whitespace-pre-wrap wrap-break-word">
                {modCase.reason ?? t("table.noReason")}
              </dd>
              <dt className="text-text-muted">{t("table.date")}</dt>
              <dd>{formatDate(modCase.createdAt)}</dd>
              {modCase.duration !== null && (
                <>
                  <dt className="text-text-muted">{t("common:labels.duration")}</dt>
                  <dd>{formatDuration(modCase.duration, i18n.language)}</dd>
                </>
              )}
              {modCase.expiresAt && (
                <>
                  <dt className="text-text-muted">{t("deleteDialog.expires")}</dt>
                  <dd>{formatDate(modCase.expiresAt)}</dd>
                </>
              )}
            </dl>
          </TableCell>
        </TableRow>
      )}
    </>
  );
}

function StatusLine({ modCase }: { modCase: ModCase }) {
  const { t, i18n } = useTranslation("moderation");
  const now = Date.now();
  const status = caseStatus(modCase, now);
  if (!status) return null;

  const failed = status === "unbanFailed";
  return (
    <span
      className={`mt-1 block min-w-28 text-xs ${failed ? "max-w-44 text-danger" : "text-text-muted"}`}
    >
      {status === "running" && modCase.expiresAt
        ? t("status.running", { when: formatTimeUntil(modCase.expiresAt, now, i18n.language) })
        : t(`status.${status}`)}
    </span>
  );
}
