import type { ReactElement, ReactNode } from "react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "./tooltip";

/**
 * A short explanation on hover or focus. Use it instead of the `title`
 * attribute, which each browser draws differently and keyboards cannot reach.
 */
export function Hint({ text, children }: { text: ReactNode; children: ReactElement }) {
  return (
    <TooltipProvider delayDuration={300}>
      <Tooltip>
        <TooltipTrigger asChild>{children}</TooltipTrigger>
        <TooltipContent className="max-w-xs whitespace-pre-wrap wrap-break-word">{text}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
