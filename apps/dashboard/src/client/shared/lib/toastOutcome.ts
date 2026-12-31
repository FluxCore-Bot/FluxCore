import i18next from "i18next";
import { toast } from "sonner";

/** What the server says after the bot was asked to do something in Discord. */
export interface BotOutcome {
  /** The key of a text, set when the change was saved but Discord could not be updated to match. */
  warning?: string;
}

/** Report success, unless Discord disagrees. */
export function toastOutcome(message: string, outcome?: BotOutcome): void {
  if (outcome?.warning) toast.warning(message, { description: i18next.t(outcome.warning) });
  else toast.success(message);
}
