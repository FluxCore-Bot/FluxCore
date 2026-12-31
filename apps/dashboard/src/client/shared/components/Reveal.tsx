import { useState, type ReactNode } from "react";
import { cn } from "../lib/utils";

interface RevealProps {
  when: boolean;
  className?: string;
  children: ReactNode;
}

/**
 * Settings that belong to a switch. They ease out from under it when it is
 * turned on, and are simply there when the page opens with it on already.
 */
export function Reveal({ when, className, children }: RevealProps) {
  const [wasOff, setWasOff] = useState(!when);
  if (!when && !wasOff) setWasOff(true);
  if (!when) return null;
  return (
    <div className={cn(wasOff && "animate-in fade-in-0 slide-in-from-top-1 duration-200 ease-arrive", className)}>
      {children}
    </div>
  );
}
