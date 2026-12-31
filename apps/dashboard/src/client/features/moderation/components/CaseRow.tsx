import { useState } from "react";
import { useTranslation } from "react-i18next";
import { DiscordUser } from "../../../shared/components/DiscordUser";
import { Icon } from "../../../shared/components/Icon";
import type { GuildMember, ModCase } from "../../../shared/lib/schemas";
import { Badge, type BadgeProps } from "../../../shared/ui/badge";
import { Button } from "../../../shared/ui/button";
import { TableCell, TableRow } from "../../../shared/ui/table";
import { caseStatus, formatDuration, formatTimeUntil } from "../lib/caseStatus";

/** By how much the member lost: their place, their access for a while, or nothing. */
export const ACTION_BADGES: Record<string, BadgeProps["variant"]> = {
  ban: "destructive",
  tempban: "warning",
  softban: "warning",
  kick: "warning",
  timeout: "default",
  note: "secondary",
};

interface CaseProps {
  modCase: ModCase;
  people: ReadonlyMap<string, GuildMember>;
  canManage: boolean;
  /** Member the list is already filtered to, whose name need not offer it again. */
  filteredUser: string | undefined;
  onShowMember: (userId: string) => void;
  onEdit: (modCase: ModCase) => void;
  onDelete: (modCase: ModCase) => void;
}

/** One case as a table row, expandable to its full reason and history. */
export function CaseRow({ columns, ...props }: CaseProps & { columns: number }) {
  const { modCase, people, canManage } = props;
  const { i18n } = useTranslation("moderation");
  const [open, setOpen] = useState(false);
  const detailsId = `case-${modCase.id}-details`;
  const created = new Date(modCase.createdAt);

  return (
    <>
      <TableRow>
        <TableCell className="px-3 py-1.5">
          <DetailsToggle modCase={modCase} open={open} controls={detailsId} onToggle={setOpen} />
        </TableCell>
        <TableCell className="px-3 py-1.5">
          <Action modCase={modCase} />
        </TableCell>
        <TableCell className="px-3 py-1.5">
          <Target {...props} />
        </TableCell>
        <TableCell className="px-3 py-1.5">
          <DiscordUser id={modCase.moderatorId} user={people.get(modCase.moderatorId)} />
        </TableCell>
        <TableCell className="w-full min-w-40 px-3 py-1.5 text-text-muted">
          <Reason modCase={modCase} />
        </TableCell>
        <TableCell className="px-3 py-1.5 whitespace-nowrap text-text-muted">
          <time dateTime={modCase.createdAt}>
            <span className="block">{created.toLocaleDateString(i18n.language)}</span>
            <span className="block text-xs">
              {created.toLocaleTimeString(i18n.language, { timeStyle: "short" })}
            </span>
          </time>
        </TableCell>
        {canManage && (
          <TableCell className="px-3 py-1.5">
            <CaseActions {...props} />
          </TableCell>
        )}
      </TableRow>
      {open && (
        <TableRow id={detailsId} className="bg-surface-low hover:bg-surface-low">
          <TableCell colSpan={columns} className="px-5">
            <CaseDetails modCase={modCase} people={people} />
          </TableCell>
        </TableRow>
      )}
    </>
  );
}

/** The same case stacked, for screens too narrow for the table. */
export function CaseCard(props: CaseProps) {
  const { modCase, people, canManage } = props;
  const { t, i18n } = useTranslation("moderation");
  const [open, setOpen] = useState(false);
  const detailsId = `case-${modCase.id}-details`;

  return (
    <li className="space-y-3 rounded-lg bg-surface-low p-4 glass-edge">
      <div className="flex items-start justify-between gap-3">
        <Action modCase={modCase} />
        <time dateTime={modCase.createdAt} className="text-end text-xs text-text-muted">
          {formatDateTime(modCase.createdAt, i18n.language)}
        </time>
      </div>
      <Target {...props} />
      <div className="text-sm text-text-muted">
        <Reason modCase={modCase} />
      </div>
      <div className="flex items-center gap-2 text-sm text-text-muted">
        {t("table.moderator")}
        <DiscordUser id={modCase.moderatorId} user={people.get(modCase.moderatorId)} />
      </div>
      <div className="flex items-center justify-between">
        <DetailsToggle modCase={modCase} open={open} controls={detailsId} onToggle={setOpen} large />
        {canManage && <CaseActions {...props} large />}
      </div>
      {open && (
        <div id={detailsId} className="border-t border-border pt-3">
          <CaseDetails modCase={modCase} people={people} />
        </div>
      )}
    </li>
  );
}

function formatDateTime(iso: string, language: string): string {
  return new Date(iso).toLocaleString(language, { dateStyle: "medium", timeStyle: "short" });
}

function Target({ modCase, people, filteredUser, onShowMember }: CaseProps) {
  const { t } = useTranslation("moderation");
  const user = people.get(modCase.targetId);
  return (
    <DiscordUser
      id={modCase.targetId}
      user={user}
      showId
      action={
        filteredUser === modCase.targetId
          ? undefined
          : {
              label: t("showCases", { name: user?.displayName ?? modCase.targetId }),
              onClick: () => onShowMember(modCase.targetId),
            }
      }
    />
  );
}

function Action({ modCase }: { modCase: ModCase }) {
  const { t } = useTranslation("moderation");
  return (
    <div>
      <Badge variant={ACTION_BADGES[modCase.action] ?? "secondary"}>
        {t(`actions.${modCase.action}`, { defaultValue: modCase.action })}
      </Badge>
      <StatusLine modCase={modCase} />
    </div>
  );
}

function Reason({ modCase }: { modCase: ModCase }) {
  const { t } = useTranslation("moderation");
  return (
    <p dir="auto" className="line-clamp-2 wrap-break-word">
      {modCase.reason ?? t("table.noReason")}
    </p>
  );
}

interface DetailsToggleProps {
  modCase: ModCase;
  open: boolean;
  controls: string;
  onToggle: (open: boolean) => void;
  large?: boolean;
}

function DetailsToggle({ modCase, open, controls, onToggle, large }: DetailsToggleProps) {
  const { t } = useTranslation("moderation");
  return (
    <Button
      variant="ghost"
      size="sm"
      className={`gap-1 px-2 font-mono text-text-muted ${large ? "h-11" : ""}`}
      aria-expanded={open}
      aria-controls={open ? controls : undefined}
      aria-label={t("details", { id: modCase.number })}
      onClick={() => onToggle(!open)}
    >
      <Icon
        name={open ? "expand_more" : "chevron_right"}
        size={16}
        className={open ? "" : "rtl:rotate-180"}
      />
      #{modCase.number}
    </Button>
  );
}

function CaseActions({ modCase, onEdit, onDelete, large }: CaseProps & { large?: boolean }) {
  const { t } = useTranslation("moderation");
  const size = large ? "h-11 w-11" : "";
  return (
    <div className="flex gap-2">
      <Button
        variant="ghost"
        size="icon"
        className={size}
        onClick={() => onEdit(modCase)}
        title={t("editReason")}
        aria-label={`${t("editReason")} #${modCase.number}`}
      >
        <Icon name="edit" size={16} />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        className={`hover:text-danger ${size}`}
        onClick={() => onDelete(modCase)}
        title={t("deleteCase")}
        aria-label={`${t("deleteCase")} #${modCase.number}`}
      >
        <Icon name="delete" size={16} />
      </Button>
    </div>
  );
}

function CaseDetails({ modCase, people }: Pick<CaseProps, "modCase" | "people">) {
  const { t, i18n } = useTranslation("moderation");
  return (
    <div className="space-y-4 text-sm">
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-2">
        <dt className="text-text-muted">{t("table.reason")}</dt>
        <dd dir="auto" className="max-w-prose whitespace-pre-wrap wrap-break-word">
          {modCase.reason ?? t("table.noReason")}
        </dd>
        <dt className="text-text-muted">{t("table.date")}</dt>
        <dd>{formatDateTime(modCase.createdAt, i18n.language)}</dd>
        {modCase.duration !== null && (
          <>
            <dt className="text-text-muted">{t("common:labels.duration")}</dt>
            <dd>{formatDuration(modCase.duration, i18n.language)}</dd>
          </>
        )}
        {modCase.expiresAt && (
          <>
            <dt className="text-text-muted">{t("deleteDialog.expires")}</dt>
            <dd>{formatDateTime(modCase.expiresAt, i18n.language)}</dd>
          </>
        )}
      </dl>
      {modCase.edits.length > 0 && (
        <ul className="space-y-3 border-t border-border pt-3">
          {modCase.edits.map((edit) => (
            <li key={edit.id}>
              <p>
                {t("edited", { name: people.get(edit.editorId)?.displayName ?? edit.editorId })}
                <time dateTime={edit.createdAt} className="ms-2 text-text-muted">
                  {formatDateTime(edit.createdAt, i18n.language)}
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
