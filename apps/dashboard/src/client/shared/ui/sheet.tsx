import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { cn } from "../lib/utils";
import { Button } from "./button";

interface SheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  /**
   * On wide screens the page stays usable beside the panel, so the next item
   * in a list is one click away. Set this where the panel covers the page.
   */
  modal?: boolean;
  /** For editing, which needs more room than reading. */
  wide?: boolean;
  /** Buttons next to the close button, such as previous and next. */
  controls?: React.ReactNode;
  children: React.ReactNode;
  /** Buttons that stay in view at the bottom. */
  footer?: React.ReactNode;
}

/** A panel at the end of the screen for the details of one thing on the page. */
export function Sheet({ open, onClose, title, modal = false, wide, controls, children, footer }: SheetProps) {
  const { t } = useTranslation("common");
  const opener = React.useRef<Element | null>(null);

  return (
    <DialogPrimitive.Root open={open} onOpenChange={(next) => !next && onClose()} modal={modal}>
      <DialogPrimitive.Portal>
        {modal && (
          <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/60 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
        )}
        <DialogPrimitive.Content
          aria-describedby={undefined}
          // Beside a usable page, a click on the page is not a wish to close.
          onInteractOutside={(event) => {
            if (!modal) event.preventDefault();
          }}
          onOpenAutoFocus={() => {
            opener.current = document.activeElement;
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            if (opener.current instanceof HTMLElement && opener.current.isConnected) opener.current.focus();
          }}
          className={cn(
            "fixed inset-e-0 bottom-0 z-50 flex w-full flex-col border-s border-border bg-surface-container text-text shadow-[0_8px_32px_rgba(0,0,0,0.4)] duration-200",
            wide ? "sm:w-2xl" : "sm:w-md",
            modal ? "top-0" : "top-14 z-40",
            "data-[state=open]:animate-in data-[state=open]:slide-in-from-right-8 data-[state=open]:fade-in-0 rtl:data-[state=open]:slide-in-from-left-8",
          )}
        >
          <div className="flex items-center gap-1 border-b border-border py-2 ps-5 pe-3">
            <DialogPrimitive.Title className="min-w-0 flex-1 truncate font-semibold">{title}</DialogPrimitive.Title>
            {controls}
            <DialogPrimitive.Close asChild>
              <Button variant="ghost" size="icon" className="pointer-coarse:h-11 pointer-coarse:w-11" aria-label={t("actions.close")}>
                <X size={18} strokeWidth={1.5} aria-hidden="true" />
              </Button>
            </DialogPrimitive.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-5">{children}</div>
          {footer && <div className="flex flex-wrap gap-2 border-t border-border px-5 py-3">{footer}</div>}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
