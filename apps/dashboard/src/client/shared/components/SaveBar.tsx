import { useTranslation } from "react-i18next";
import { Button } from "../ui/button";
import { Collapsible, CollapsibleContent } from "../ui/collapsible";

interface SaveBarProps {
  dirty: boolean;
  saving: boolean;
  invalid?: boolean;
  onDiscard: () => void;
}

/**
 * Appears at the bottom of a form once something changed, and stays in view
 * while scrolling. Save submits the form around it.
 */
export function SaveBar({ dirty, saving, invalid, onDiscard }: SaveBarProps) {
  const { t } = useTranslation(["common", "rules"]);
  return (
    // No box of its own, which would keep the bar from sticking to the screen.
    <Collapsible open={dirty} className="contents">
      {/* At the start, because messages appear at the end and would cover them. */}
      <CollapsibleContent className="sticky bottom-4 z-30 mt-4 flex max-w-4xl flex-wrap items-center gap-2 rounded-lg bg-surface-high px-5 py-3 shadow-[0_8px_32px_rgba(0,0,0,0.4)] glass-edge data-[state=open]:animate-in data-[state=open]:duration-250 data-[state=open]:ease-arrive data-[state=open]:fade-in-0 data-[state=open]:slide-in-from-bottom-4 data-[state=closed]:pointer-events-none data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:slide-out-to-bottom-2">
        <Button type="submit" disabled={saving || invalid || !dirty}>
          {t("common:actions.save")}
        </Button>
        <Button variant="ghost" onClick={onDiscard} disabled={saving || !dirty}>
          {t("rules:editor.discardChanges")}
        </Button>
      </CollapsibleContent>
    </Collapsible>
  );
}
