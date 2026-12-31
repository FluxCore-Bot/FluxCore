import { useTranslation } from "react-i18next";
import { Button } from "../ui/button";

interface SaveBarProps {
  dirty: boolean;
  saving: boolean;
  onDiscard: () => void;
}

/**
 * Appears at the bottom of a form once something changed, and stays in view
 * while scrolling. Its first button submits the form around it.
 */
export function SaveBar({ dirty, saving, onDiscard }: SaveBarProps) {
  const { t } = useTranslation(["common", "rules"]);
  if (!dirty) return null;
  return (
    <div className="sticky bottom-4 z-30 mt-4 flex max-w-4xl flex-wrap items-center justify-end gap-2 rounded-lg bg-surface-high px-5 py-3 shadow-[0_8px_32px_rgba(0,0,0,0.4)] glass-edge animate-in fade-in-0 slide-in-from-bottom-2">
      <Button type="button" variant="ghost" onClick={onDiscard} disabled={saving}>
        {t("rules:editor.discardChanges")}
      </Button>
      <Button type="submit" disabled={saving}>
        {t("common:actions.save")}
      </Button>
    </div>
  );
}
