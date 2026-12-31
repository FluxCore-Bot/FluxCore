import { createContext, useContext, useState, type ReactNode } from "react";

const ExitContext = createContext<(() => void) | null>(null);

/**
 * Keeps a panel on screen while it slides out. Wrap a panel that is mounted to
 * open it: `<PanelPresence>{editing && <Editor />}</PanelPresence>`.
 */
export function PanelPresence({ children }: { children: ReactNode }) {
  const [shown, setShown] = useState(children);
  if (children && children !== shown) setShown(children);
  if (!shown) return null;
  return <ExitContext.Provider value={children ? null : () => setShown(null)}>{shown}</ExitContext.Provider>;
}

/** Set while the panel around it is leaving. Call it once the panel is gone. */
export function usePanelExit(): (() => void) | null {
  return useContext(ExitContext);
}
