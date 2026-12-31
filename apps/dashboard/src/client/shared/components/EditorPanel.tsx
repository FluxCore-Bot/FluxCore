import { useId, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useDiscardPrompt } from "../hooks/useDiscardPrompt";
import { Button } from "../ui/button";
import { Sheet } from "../ui/sheet";
import { usePanelExit } from "./PanelPresence";

interface EditorPanelProps {
  title: string;
  /** What the main button says, such as "Create" or "Save". */
  saveLabel: string;
  saving: boolean;
  /** Whether closing now would lose something. */
  dirty: boolean;
  /** For staff who may look at the item but not change it. */
  readOnly?: boolean;
  onSave: () => void;
  onClose: () => void;
  children: ReactNode;
}

/**
 * Creates or edits one item of a list, in a panel at the side. Mount it to
 * open it, with a key per item, so its fields start from that item, and inside
 * a PanelPresence, so it can slide out again.
 */
export function EditorPanel({
  title,
  saveLabel,
  saving,
  dirty,
  readOnly,
  onSave,
  onClose,
  children,
}: EditorPanelProps) {
  const { t } = useTranslation("common");
  const formId = useId();
  // Saved or given up already, so there is nothing left to protect.
  const leaving = usePanelExit() !== null;
  const { guard, prompt } = useDiscardPrompt(dirty && !leaving);
  const close = () => guard(onClose);

  return (
    <>
      {prompt}
      <Sheet
        open
        modal
        wide
        onClose={close}
        title={title}
        footer={
          !readOnly && (
            <>
              <Button type="submit" form={formId} disabled={saving}>
                {saveLabel}
              </Button>
              <Button variant="ghost" onClick={close} disabled={saving}>
                {t("actions.cancel")}
              </Button>
            </>
          )
        }
      >
        <form
          id={formId}
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            if (!saving && !leaving) onSave();
          }}
        >
          <fieldset disabled={readOnly} className="min-w-0 space-y-6">
            {children}
          </fieldset>
        </form>
      </Sheet>
    </>
  );
}
