import type { MouseEvent, ReactNode } from "react";
import { Button } from "../ui/button";
import { Table, TableRow } from "../ui/table";

/** The table every list page uses. Rows come from the caller. */
export function ListTable({ children }: { children: ReactNode }) {
  return (
    <div className="overflow-hidden rounded-lg bg-surface-low glass-edge">
      <Table>{children}</Table>
    </div>
  );
}

interface OpenProps {
  /** Whether this row is the one in the details panel. */
  open: boolean;
  onOpen: () => void;
}

/** Opens a row from anywhere on it, except from its own links and buttons. */
export function openOnClick(onOpen: () => void) {
  return (event: MouseEvent<HTMLElement>) => {
    if (event.target instanceof Element && event.target.closest("a, button")) return;
    // Someone copying an id or a reason is not asking for details.
    if (window.getSelection()?.toString()) return;
    onOpen();
  };
}

/** A row that opens its details. It also needs an OpenButton, for the keyboard. */
export function ListRow({ open, onOpen, children }: OpenProps & { children: ReactNode }) {
  return (
    <TableRow onClick={openOnClick(onOpen)} className={`cursor-pointer ${open ? "bg-surface-high" : ""}`}>
      {children}
    </TableRow>
  );
}

interface OpenButtonProps extends OpenProps {
  /** Only when the text on the button does not say enough. */
  label?: string;
  className?: string;
  children: ReactNode;
}

export function OpenButton({ open, onOpen, label, className = "", children }: OpenButtonProps) {
  return (
    <Button
      variant="ghost"
      size="sm"
      className={`px-2 text-start sm:-ms-2 font-mono text-text-muted ${className}`}
      aria-haspopup="dialog"
      aria-expanded={open}
      aria-label={label}
      onClick={onOpen}
    >
      {children}
    </Button>
  );
}
