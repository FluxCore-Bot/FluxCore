import { useBlocker } from "@tanstack/react-router";
import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { ConfirmDialog } from "../components/ConfirmDialog";

interface DiscardPrompt {
  /** Do this now, or after the user agrees to lose their edits. */
  guard: (action: () => void) => void;
  /** Must be rendered for the question to appear. */
  prompt: ReactNode;
}

/**
 * Protects unsaved edits. Leaving the page asks first, a closed or reloaded
 * tab gets the browser's own warning, and anything else that would drop the
 * edits, such as closing a dialog, can be wrapped in `guard`.
 */
export function useDiscardPrompt(dirty: boolean): DiscardPrompt {
  const { t } = useTranslation(["rules", "common"]);
  const [pending, setPending] = useState<(() => void) | null>(null);
  const blocker = useBlocker({
    // Changing a filter or tab in the address keeps the page, and the edits.
    shouldBlockFn: ({ current, next }) => dirty && current.pathname !== next.pathname,
    enableBeforeUnload: dirty,
    withResolver: true,
  });
  const leaving = blocker.status === "blocked";

  return {
    guard: (action) => (dirty ? setPending(() => action) : action()),
    prompt: (
      <ConfirmDialog
        open={leaving || pending !== null}
        onOpenChange={(open) => {
          if (open) return;
          setPending(null);
          blocker.reset?.();
        }}
        title={t("rules:editor.discardChangesTitle")}
        description={t("common:confirm.unsavedChanges")}
        confirmLabel={t("rules:editor.discardChanges")}
        destructive
        onConfirm={() => {
          pending?.();
          blocker.proceed?.();
        }}
      />
    ),
  };
}
