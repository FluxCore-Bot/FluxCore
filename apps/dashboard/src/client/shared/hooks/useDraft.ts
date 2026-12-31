import { useState } from "react";

interface Draft<T> {
  /** The values in the form. Undefined until the saved ones have loaded. */
  draft: T | undefined;
  set: (change: Partial<T>) => void;
  /** Back to what is saved. */
  reset: () => void;
  dirty: boolean;
}

/**
 * The values of a settings form, starting from the saved ones. They follow the
 * saved values when those change, and never when a refresh finds the same.
 */
export function useDraft<T extends object>(saved: T | undefined): Draft<T> {
  const key = JSON.stringify(saved);
  const [base, setBase] = useState(key);
  const [draft, setDraft] = useState(saved);
  if (key !== base) {
    setBase(key);
    setDraft(saved);
  }
  return {
    draft: key === base ? draft : saved,
    set: (change) => setDraft((now) => now && { ...now, ...change }),
    reset: () => setDraft(saved),
    dirty: key === base && JSON.stringify(draft) !== key,
  };
}
