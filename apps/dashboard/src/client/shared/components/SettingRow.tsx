import type { ReactNode } from "react";

/** Settings of one kind, one below the other. */
export function SettingsGroup({ children }: { children: ReactNode }) {
  return <div className="max-w-4xl divide-y divide-border rounded-lg bg-surface-container px-5 glass-edge">{children}</div>;
}

interface SettingRowProps {
  /** Ids the control points at with aria-labelledby or aria-describedby. */
  id: string;
  /** Set when the control is a form field, so clicking the name reaches it. */
  htmlFor?: string;
  label: string;
  description?: string;
  /** What is wrong with the current value, under the control. */
  error?: string;
  children: ReactNode;
}

/** What a setting is on one side, its control on the other. Stacked on phones. */
export function SettingRow({ id, htmlFor, label, description, error, children }: SettingRowProps) {
  return (
    <div className="grid items-center gap-x-8 gap-y-3 py-4 sm:grid-cols-[minmax(0,1fr)_16rem]">
      <div>
        {htmlFor ? (
          <label id={`${id}-label`} htmlFor={htmlFor} className="block text-sm font-medium">
            {label}
          </label>
        ) : (
          <p id={`${id}-label`} className="text-sm font-medium">
            {label}
          </p>
        )}
        {description && (
          <p id={`${id}-desc`} className="mt-1 max-w-prose text-sm text-text-muted">
            {description}
          </p>
        )}
      </div>
      <div className="flex flex-col items-start sm:items-end">
        {children}
        {error && (
          <p id={`${id}-error`} className="mt-2 w-full text-sm text-danger">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
