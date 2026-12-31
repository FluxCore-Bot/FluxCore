import * as React from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { cn } from "../lib/utils";

type InputProps = React.InputHTMLAttributes<HTMLInputElement>;

const fieldClass =
  "flex h-9 w-full rounded-sm border border-field-border bg-surface-lowest px-3 py-1 text-sm text-text transition-[border-color,box-shadow] file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-outline focus-visible:outline-none focus-visible:border-accent focus-visible:shadow-[0_0_4px_rgba(163,166,255,0.10)] disabled:cursor-not-allowed disabled:opacity-50";

/**
 * A text field. `type="number"` gets our own step buttons, because every
 * browser draws its own. For dates use DatePicker, for colors ColorPicker.
 */
const Input = React.forwardRef<HTMLInputElement, InputProps>(({ className, type, ...props }, ref) =>
  type === "number" ? (
    <NumberInput ref={ref} className={className} {...props} />
  ) : (
    <input type={type} className={cn(fieldClass, className)} ref={ref} {...props} />
  ),
);
Input.displayName = "Input";

const NumberInput = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, disabled, readOnly, ...props }, ref) => {
    const field = React.useRef<HTMLInputElement>(null);
    React.useImperativeHandle(ref, () => field.current!, []);

    function step(direction: "up" | "down") {
      const input = field.current;
      if (!input) return;
      if (direction === "up") input.stepUp();
      else input.stepDown();
      // Stepping from code is silent; this is what makes onChange run.
      input.dispatchEvent(new Event("input", { bubbles: true }));
    }

    return (
      <span className={cn("relative flex h-9 w-full", className)}>
        <input
          {...props}
          ref={field}
          type="number"
          disabled={disabled}
          readOnly={readOnly}
          // Scrolling the page over a focused field would change it in some browsers.
          onWheel={(e) => e.currentTarget.blur()}
          className={cn(fieldClass, "h-full pe-7")}
        />
        {/* The arrow keys do the same, so these stay out of the tab order. */}
        <span aria-hidden="true" className="absolute inset-y-px end-px flex w-6 flex-col">
          {(["up", "down"] as const).map((direction) => {
            const Arrow = direction === "up" ? ChevronUp : ChevronDown;
            return (
              <button
                key={direction}
                type="button"
                tabIndex={-1}
                disabled={disabled || readOnly}
                // Keeps the caret in the field.
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => step(direction)}
                className="flex flex-1 items-center justify-center text-text-muted hover:bg-surface-hover hover:text-text disabled:pointer-events-none disabled:opacity-50"
              >
                <Arrow size={12} strokeWidth={1.5} />
              </button>
            );
          })}
        </span>
      </span>
    );
  },
);
NumberInput.displayName = "NumberInput";

export { Input };
