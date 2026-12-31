/** Work only the bot can do, asked for by the dashboard. */
export type BotTask = { guildId: string } & (
  | { type: "rolePanel.publish"; id: number }
  /** Refresh an already posted panel; never posts a new message. */
  | { type: "rolePanel.refresh"; id: number }
  | { type: "ticketPanel.publish"; id: number }
  | { type: "ticket.close"; id: number; userId: string; reason?: string }
  | { type: "scheduled.test"; id: number }
  | { type: "welcome.test"; userId: string }
  | { type: "giveaway.end"; id: number }
  | { type: "giveaway.reroll"; id: number }
  | { type: "lockdown.lift"; userId: string }
  | { type: "suggestion.setStatus"; id: number; status: string; userId: string; reason?: string }
);

export const BOT_TASK_FAILURES = [
  /** The dashboard got no answer from the bot. */
  "unreachable",
  "notFound",
  "channelMissing",
  "cannotPost",
  "messageMissing",
  "nothingToSend",
  "notAllowedNow",
  "failed",
] as const;
export type BotTaskFailure = (typeof BOT_TASK_FAILURES)[number];

export type BotTaskResult =
  | {
      ok: true;
      /** The change was made, but Discord could not be updated to match. */
      warning?: BotTaskFailure;
      channelId?: string;
    }
  | { ok: false; reason: BotTaskFailure };

export class BotTaskError extends Error {
  constructor(public readonly reason: BotTaskFailure) {
    super(`Bot task failed: ${reason}`);
    this.name = "BotTaskError";
  }
}
