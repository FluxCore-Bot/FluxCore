import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useMediaQuery } from "../hooks/useMediaQuery";
import { cn } from "../lib/utils";
import { Button } from "../ui/button";
import { Sheet } from "../ui/sheet";
import { Icon } from "./Icon";

interface DetailPanelProps<T> {
  /** The item to show, or undefined when the panel is closed. */
  item: T | undefined;
  /** The list it came from, for going through it one by one. */
  items: T[];
  onOpen: (item: T) => void;
  onClose: () => void;
  title: (item: T) => string;
  footer?: (item: T) => ReactNode;
  children: (item: T) => ReactNode;
}

/** The next item comes from below and the previous one from above, as in the list. */
const TRAVEL = {
  down: "slide-in-from-bottom-3",
  up: "slide-in-from-top-3",
};

/** Everything about one row, beside the list it came from. */
export function DetailPanel<T extends { id: number | string }>({
  item,
  items,
  onOpen,
  onClose,
  title,
  footer,
  children,
}: DetailPanelProps<T>) {
  const { t } = useTranslation("common");
  const covers = useMediaQuery("(max-width: 1023px)");
  // Keep the item on screen while the panel closes.
  const [shown, setShown] = useState(item);
  const [open, setOpen] = useState(item !== undefined);
  const [travel, setTravel] = useState<keyof typeof TRAVEL | null>(null);
  if (open !== (item !== undefined)) {
    setOpen(item !== undefined);
    setTravel(null);
  }
  if (item && item !== shown) {
    setShown(item);
    if (open && shown && item.id !== shown.id) {
      const index = (id: T["id"]) => items.findIndex((other) => other.id === id);
      setTravel(index(item.id) < index(shown.id) ? "up" : "down");
    }
  }
  if (!shown) return null;

  const position = items.findIndex((other) => other.id === shown.id);
  const step = (label: string, icon: string, target: T | undefined) => (
    <Button
      variant="ghost"
      size="icon"
      className="pointer-coarse:h-11 pointer-coarse:w-11"
      aria-label={label}
      disabled={!target}
      onClick={() => target && onOpen(target)}
    >
      <Icon name={icon} size={18} />
    </Button>
  );

  return (
    <Sheet
      open={item !== undefined}
      onClose={onClose}
      modal={covers}
      title={title(shown)}
      controls={
        <>
          {step(t("pagination.previous"), "expand_less", items[position - 1])}
          {step(t("pagination.next"), "expand_more", position < 0 ? undefined : items[position + 1])}
        </>
      }
      footer={footer?.(shown)}
    >
      <div
        key={shown.id}
        className={cn("space-y-6 text-sm", travel && `animate-in fade-in-70 duration-200 ease-arrive ${TRAVEL[travel]}`)}
      >
        {children(shown)}
      </div>
    </Sheet>
  );
}

/** The facts about an item, one below the other. */
export function Facts({ children }: { children: ReactNode }) {
  return <dl className="space-y-4">{children}</dl>;
}

export function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="mb-1 text-xs font-medium text-text-muted">{label}</dt>
      <dd className="wrap-break-word">{children}</dd>
    </div>
  );
}

/** What someone wrote, exactly as they wrote it. */
export function FullText({ children }: { children: ReactNode }) {
  return (
    <p dir="auto" className="whitespace-pre-wrap wrap-break-word">
      {children}
    </p>
  );
}
