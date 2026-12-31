import type { ReactNode } from "react";
import { useDiscardPrompt } from "../hooks/useDiscardPrompt";
import { SaveBar } from "./SaveBar";

interface SettingsFormProps {
  dirty: boolean;
  saving: boolean;
  /** Set while a field holds something the server would refuse. */
  invalid?: boolean;
  /** For staff who may see these settings but not change them. */
  readOnly?: boolean;
  onSave: () => void;
  onDiscard: () => void;
  children: ReactNode;
}

/** Settings that are saved together, once the save bar's button is pressed. */
export function SettingsForm({ dirty, saving, invalid, readOnly, onSave, onDiscard, children }: SettingsFormProps) {
  const { prompt } = useDiscardPrompt(dirty);
  return (
    // noValidate: the browser's own error bubbles look different everywhere,
    // and are in the browser's language. The rows show their own.
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (dirty && !invalid && !saving) onSave();
      }}
    >
      {prompt}
      <fieldset disabled={readOnly} className="min-w-0 space-y-6">
        {children}
      </fieldset>
      <SaveBar dirty={dirty} saving={saving} invalid={invalid} onDiscard={onDiscard} />
    </form>
  );
}

interface SettingsSectionProps {
  title: string;
  description?: string;
  children: ReactNode;
}

/** A titled part of a longer settings page. */
export function SettingsSection({ title, description, children }: SettingsSectionProps) {
  return (
    <section className="max-w-4xl space-y-3">
      <div>
        <h2 className="text-base font-semibold">{title}</h2>
        {description && <p className="mt-1 max-w-prose text-sm text-text-muted">{description}</p>}
      </div>
      {children}
    </section>
  );
}
