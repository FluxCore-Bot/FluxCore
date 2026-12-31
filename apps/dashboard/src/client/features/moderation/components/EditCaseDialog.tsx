import { useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { MAX_REASON_LENGTH } from "@fluxcore/systems/moderation/constants";
import type { ModCase } from "../../../shared/lib/schemas";
import { Button } from "../../../shared/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../../../shared/ui/dialog";
import { Label } from "../../../shared/ui/label";
import { Textarea } from "../../../shared/ui/textarea";

interface EditCaseDialogProps {
  /** The case being edited, or null when the dialog is closed. */
  modCase: ModCase | null;
  saving: boolean;
  onClose: () => void;
  /** Resolves true once saved. The text is kept until then. */
  onSave: (modCase: ModCase, reason: string) => Promise<boolean>;
}

/**
 * Corrects a case's reason. Closing by Esc or an outside click keeps the text
 * for next time, since both are easy to do by accident; Cancel discards it.
 */
export function EditCaseDialog({ modCase, saving, onClose, onSave }: EditCaseDialogProps) {
  const drafts = useRef(new Map<number, string>());
  // Keep the form on screen while the dialog animates out.
  const [shown, setShown] = useState(modCase);
  if (modCase && modCase !== shown) setShown(modCase);

  return (
    <Dialog open={modCase !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        {shown && (
          <EditForm
            key={shown.id}
            modCase={shown}
            draft={drafts.current.get(shown.id)}
            saving={saving}
            onDraft={(reason) => drafts.current.set(shown.id, reason)}
            onCancel={() => {
              drafts.current.delete(shown.id);
              onClose();
            }}
            onSave={async (reason) => {
              if (await onSave(shown, reason)) drafts.current.delete(shown.id);
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

interface EditFormProps {
  modCase: ModCase;
  draft: string | undefined;
  saving: boolean;
  onDraft: (reason: string) => void;
  onCancel: () => void;
  onSave: (reason: string) => Promise<void>;
}

function EditForm({ modCase, draft, saving, onDraft, onCancel, onSave }: EditFormProps) {
  const { t } = useTranslation("moderation");
  const original = modCase.reason ?? "";
  const [reason, setReason] = useState(draft ?? original);
  const restored = useRef(draft !== undefined && draft !== original).current;
  const fieldId = useId();
  const messageId = useId();

  const trimmed = reason.trim();
  const error =
    trimmed === ""
      ? t("editDialog.required")
      : trimmed.length > MAX_REASON_LENGTH
        ? t("editDialog.tooLong", { max: MAX_REASON_LENGTH })
        : null;

  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!error && trimmed !== original) void onSave(trimmed);
      }}
    >
      <DialogHeader>
        <DialogTitle>{t("editDialog.title", { id: modCase.number })}</DialogTitle>
      </DialogHeader>
      <div>
        <Label htmlFor={fieldId}>{t("table.reason")}</Label>
        {/* No maxLength: it would silently cut a paste, and older reasons can be longer. */}
        <Textarea
          id={fieldId}
          dir="auto"
          rows={4}
          value={reason}
          onChange={(e) => {
            setReason(e.target.value);
            onDraft(e.target.value);
          }}
          placeholder={t("editDialog.placeholder")}
          aria-invalid={error !== null}
          aria-describedby={messageId}
        />
        <div id={messageId} className="mt-2 flex justify-between gap-4 text-xs text-text-muted">
          <span aria-live="polite" className={error ? "text-danger" : undefined}>
            {error ?? (restored ? t("editDialog.restored") : "")}
          </span>
          <span className={`font-mono tabular-nums ${trimmed.length > MAX_REASON_LENGTH ? "text-danger" : ""}`}>
            {trimmed.length}/{MAX_REASON_LENGTH}
          </span>
        </div>
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>
          {t("common:actions.cancel")}
        </Button>
        <Button type="submit" disabled={saving || error !== null || trimmed === original}>
          {saving ? t("editDialog.saving") : t("common:actions.save")}
        </Button>
      </DialogFooter>
    </form>
  );
}
