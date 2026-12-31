import { useTranslation } from "react-i18next";
import { DiscordUser } from "../../../shared/components/DiscordUser";
import { Icon } from "../../../shared/components/Icon";
import type { GuildMember, ModCase } from "../../../shared/lib/schemas";
import { Badge, type BadgeProps } from "../../../shared/ui/badge";
import { Button } from "../../../shared/ui/button";
import { TableCell, TableRow } from "../../../shared/ui/table";
import { caseStatus, formatTimeUntil } from "../lib/caseStatus";
import { formatDate, formatDateTime, formatTime } from "../../../shared/lib/format";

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
  /** Whether this case is the one in the details panel. */
  open: boolean;
  onOpen: (modCase: ModCase) => void;
  /** Member the list is already filtered to, whose name need not offer it again. */
  filteredUser: string | undefined;
  onShowMember: (userId: string) => void;
  onEdit: (modCase: ModCase) => void;
  onDelete: (modCase: ModCase) => void;
}

/** Opens the case from anywhere on it, except from its own links and buttons. */
function openOnClick({ modCase, onOpen }: CaseProps) {
  return (event: React.MouseEvent<HTMLElement>) => {
    if (event.target instanceof Element && event.target.closest("a, button")) return;
    // Someone copying an id or a reason is not asking for details.
    if (window.getSelection()?.toString()) return;
    onOpen(modCase);
  };
}

/** One case as a table row. */
export function CaseRow(props: CaseProps) {
  const { modCase, people, canManage, open } = props;
  const created = new Date(modCase.createdAt);

  return (
    <TableRow onClick={openOnClick(props)} className={`cursor-pointer ${open ? "bg-surface-high" : ""}`}>
      <TableCell className="px-2">
        <OpenButton {...props} />
      </TableCell>
      <TableCell className="px-3">
        <Action modCase={modCase} />
      </TableCell>
      <TableCell className="px-3">
        <Target {...props} />
      </TableCell>
      <TableCell className="px-3">
        <DiscordUser id={modCase.moderatorId} user={people.get(modCase.moderatorId)} />
      </TableCell>
      <TableCell className="w-full min-w-40 px-3 text-text-muted">
        <Reason modCase={modCase} />
      </TableCell>
      <TableCell className="px-3 whitespace-nowrap text-text-muted">
        <time dateTime={modCase.createdAt}>
          <span className="block">{formatDate(created)}</span>
          <span className="block text-xs">{formatTime(created)}</span>
        </time>
      </TableCell>
      {canManage && (
        <TableCell className="px-3">
          <CaseActions {...props} />
        </TableCell>
      )}
    </TableRow>
  );
}

/** The same case stacked, for screens too narrow for the table. */
export function CaseCard(props: CaseProps) {
  const { modCase, people, canManage } = props;
  const { t } = useTranslation("moderation");

  return (
    <li onClick={openOnClick(props)} className="cursor-pointer space-y-3 rounded-lg bg-surface-low p-4 glass-edge">
      <div className="flex items-start justify-between gap-3">
        <Action modCase={modCase} />
        <time dateTime={modCase.createdAt} className="text-end text-xs text-text-muted">
          {formatDateTime(modCase.createdAt)}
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
        <OpenButton {...props} large />
        {canManage && <CaseActions {...props} large />}
      </div>
    </li>
  );
}

export function Target({
  modCase,
  people,
  filteredUser,
  onShowMember,
}: Pick<CaseProps, "modCase" | "people" | "filteredUser" | "onShowMember">) {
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

export function Action({ modCase }: { modCase: ModCase }) {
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

function OpenButton({ modCase, open, onOpen, large }: CaseProps & { large?: boolean }) {
  const { t } = useTranslation("moderation");
  return (
    <Button
      variant="ghost"
      size="sm"
      className={`px-2 font-mono text-text-muted ${large ? "h-11" : ""}`}
      aria-haspopup="dialog"
      aria-expanded={open}
      aria-label={t("details", { id: modCase.number })}
      onClick={() => onOpen(modCase)}
    >
      #{modCase.number}
    </Button>
  );
}

function CaseActions({ modCase, onEdit, onDelete, large }: CaseProps & { large?: boolean }) {
  const { t } = useTranslation("moderation");
  const size = large ? "h-11 w-11" : "h-8 w-8";
  return (
    <div className="flex gap-1">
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
