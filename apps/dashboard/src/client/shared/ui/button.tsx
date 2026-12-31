import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "../lib/utils";
import { Hint } from "./hint";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-semibold transition-[color,background-color,border-color,box-shadow,opacity,filter,scale] duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 active:scale-[0.98]",
  {
    variants: {
      variant: {
        // The gradient ends on primary-container, not accent-dim. accent-dim
        // (#6063ee) carries the accent-hover label at only 2.90:1 — the sweep
        // was wide enough that the bottom-right of every primary button failed
        // AA while the top-left passed at 6.08:1. primary-container (#9396ff)
        // is the darkest fill that still clears 4.5:1 (5.17:1), so the label
        // now passes across the whole sweep.
        default:
          "bg-gradient-to-br from-accent to-primary-container text-accent-hover shadow-[0_4px_20px_rgba(163,166,255,0.3)] hover:brightness-110",
        destructive:
          "bg-danger text-on-danger shadow-sm hover:brightness-110",
        outline:
          "border border-outline-variant/20 bg-transparent text-text hover:bg-surface-hover",
        secondary:
          "bg-surface-high text-text hover:bg-surface-hover",
        ghost:
          "text-text-muted hover:bg-surface-high hover:text-text",
        link:
          "text-accent underline-offset-4 hover:underline",
      },
      size: {
        default: "h-9 px-4 py-2",
        sm: "h-8 px-3 text-xs",
        lg: "h-10 px-6",
        icon: "h-9 w-9",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  /** Shown in our tooltip, never the browser's. It does not name the button. */
  title?: string;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, title, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    const button = (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        // A browser's default is "submit", so any button in a form would save it.
        {...(asChild ? {} : { type: "button" as const })}
        {...props}
      />
    );
    return title ? <Hint text={title}>{button}</Hint> : button;
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };
