import type { ReactNode } from "react";
import { Label } from "../ui/label";

interface FieldProps {
  /** The control's id. Its hint and error are `${id}-hint` and `${id}-error`. */
  id: string;
  label: string;
  hint?: string;
  error?: string;
  children: ReactNode;
}

/** A form field in an editor: its name above, what is wrong with it below. */
export function Field({ id, label, hint, error, children }: FieldProps) {
  return (
    <div className="min-w-0">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="mt-1 text-xs text-danger">
          {error}
        </p>
      ) : (
        hint && (
          <p id={`${id}-hint`} className="mt-1 text-xs text-text-muted">
            {hint}
          </p>
        )
      )}
    </div>
  );
}

interface FieldGroupProps {
  title: string;
  /** A button for the whole group, such as adding an entry. */
  action?: ReactNode;
  children: ReactNode;
}

/** A titled part of an editor. */
export function FieldGroup({ title, action, children }: FieldGroupProps) {
  return (
    <section className="space-y-4 border-t border-border pt-6">
      <div className="flex min-h-8 items-center justify-between gap-3">
        <h3 className="text-sm font-semibold">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}
