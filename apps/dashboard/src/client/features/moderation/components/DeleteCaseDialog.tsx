import { useRef, useState, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "../../../shared/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../../../shared/ui/dialog";
import { DiscordUser } from "../../../shared/components/DiscordUser";
import type { GuildMember, ModCase } from "../../../shared/lib/schemas";

interface DeleteCaseDialogProps {
  /** The case being deleted, or null when the dialog is closed. */
  modCase: ModCase | null;
  people: ReadonlyMap<string, GuildMember>;
  onClose: () => void;
  /** Takes focus after a deletion, when the button that opened this is gone. */
  returnFocusTo: RefObject<HTMLElement | null>;
  onConfirm: (modCase: ModCase) => void;
}

/**
 * Confirms a deletion by naming the case. An active tempban cannot be deleted:
 * the bot lifts the ban through the case row, so removing it would make the ban
 * permanent. The server enforces this too; here we explain it.
 */
export function DeleteCaseDialog({
  modCase,
  people,
  onClose,
  onConfirm,
  returnFocusTo,
}: DeleteCaseDialogProps) {
  const { t, i18n } = useTranslation("moderation");

  // Keep the last case on screen while the dialog animates out, so its text
  // does not blank for the length of the close transition.
  const [shown, setShown] = useState<ModCase | null>(modCase);
  if (modCase && modCase !== shown) setShown(modCase);

  const confirmed = useRef(false);

  const blocked = shown?.action === "tempban" && shown.active;
  const formatDate = (iso: string) =>
    new Date(iso).toLocaleString(i18n.language, { dateStyle: "medium", timeStyle: "short" });

  return (
    <Dialog open={modCase !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        onOpenAutoFocus={() => {
          confirmed.current = false;
        }}
        onCloseAutoFocus={(event) => {
          if (!confirmed.current) return;
          event.preventDefault();
          returnFocusTo.current?.focus();
        }}
      >
        {shown && (
          <>
            <DialogHeader>
              <DialogTitle>
                {t(blocked ? "deleteDialog.blockedTitle" : "deleteDialog.title", { id: shown.number })}
              </DialogTitle>
              <DialogDescription>
                {t(blocked ? "deleteDialog.blockedDesc" : "deleteDialog.irreversible")}
              </DialogDescription>
            </DialogHeader>

            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-2 rounded-md bg-surface-low p-4 text-sm">
              <dt className="text-text-muted">{t("table.action")}</dt>
              <dd className="font-medium">
                {t(`actions.${shown.action}`, { defaultValue: shown.action })}
              </dd>
              <dt className="text-text-muted">{t("table.target")}</dt>
              <dd>
                <DiscordUser id={shown.targetId} user={people.get(shown.targetId)} showId />
              </dd>
              <dt className="text-text-muted">{t("table.reason")}</dt>
              <dd dir="auto" className="max-h-32 overflow-y-auto wrap-break-word">
                {shown.reason ?? t("table.noReason")}
              </dd>
              <dt className="text-text-muted">{t("table.date")}</dt>
              <dd>{formatDate(shown.createdAt)}</dd>
              {blocked && shown.expiresAt && (
                <>
                  <dt className="text-text-muted">{t("deleteDialog.expires")}</dt>
                  <dd>{formatDate(shown.expiresAt)}</dd>
                </>
              )}
            </dl>

            <DialogFooter>
              {blocked ? (
                <Button variant="outline" onClick={onClose}>
                  {t("common:actions.close")}
                </Button>
              ) : (
                <>
                  <Button variant="ghost" onClick={onClose}>
                    {t("common:actions.cancel")}
                  </Button>
                  <Button
                    variant="destructive"
                    onClick={() => {
                      confirmed.current = true;
                      onConfirm(shown);
                      onClose();
                    }}
                  >
                    {t("deleteCase")}
                  </Button>
                </>
              )}
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
