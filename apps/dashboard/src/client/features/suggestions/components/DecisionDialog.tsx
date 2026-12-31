import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { ApiError } from "../../../shared/lib/client";
import type { Suggestion } from "../../../shared/lib/schemas";
import { toastOutcome } from "../../../shared/lib/toastOutcome";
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
import { useUpdateSuggestionStatus } from "../hooks/useSuggestions";

export interface Decision {
  suggestion: Suggestion;
  /** The status it gets, as stored. */
  status: string;
  /** The same, as the button said it. */
  label: string;
}

interface DecisionDialogProps {
  guildId: string;
  /** Null while closed. */
  decision: Decision | null;
  onClose: () => void;
}

/** Shows the whole suggestion once more, and takes an optional reason. */
export function DecisionDialog({ guildId, decision, onClose }: DecisionDialogProps) {
  if (!decision) return null;
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DecisionForm guildId={guildId} decision={decision} onClose={onClose} />
      </DialogContent>
    </Dialog>
  );
}

function DecisionForm({
  guildId,
  decision: { suggestion, status, label },
  onClose,
}: DecisionDialogProps & { decision: Decision }) {
  const { t } = useTranslation(["suggestions", "common"]);
  const updateStatus = useUpdateSuggestionStatus(guildId);
  const [reason, setReason] = useState("");

  function decide() {
    updateStatus.mutate(
      { id: suggestion.id, status, reason: reason || undefined },
      {
        onSuccess: (done) => {
          // "Denied" in the data, "rejected" in the wording.
          toastOutcome(t(`toast.${status === "denied" ? "rejected" : status}`), done);
          onClose();
        },
        onError: (err) => toast.error(err instanceof ApiError ? err.message : t("toast.actionFailed")),
      },
    );
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>{label}</DialogTitle>
      </DialogHeader>
      <div className="space-y-3">
        <p className="font-mono text-xs text-text-muted">#{suggestion.id}</p>
        <p dir="auto" className="max-h-60 overflow-y-auto text-sm whitespace-pre-wrap wrap-break-word">
          {suggestion.content}
        </p>
        <div>
          <Label htmlFor="status-reason">
            {t("common:labels.reason")} ({t("common:labels.optional")})
          </Label>
          <Textarea
            id="status-reason"
            value={reason}
            maxLength={500}
            onChange={(e) => setReason(e.target.value)}
            className="mt-1"
          />
        </div>
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          {t("common:actions.cancel")}
        </Button>
        <Button onClick={decide} disabled={updateStatus.isPending}>
          {t("common:actions.confirm")}
        </Button>
      </DialogFooter>
    </>
  );
}
