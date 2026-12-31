import { SnowflakeUtil, type Client } from "discord.js";
import { getPrisma } from "@fluxcore/database";
import { logger } from "@fluxcore/utils";
import { closeTicketInDiscord } from "./close.js";
import { getInactiveTickets } from "./persistence.js";

const CHECK_INTERVAL_MS = 5 * 60_000;
const HOUR_MS = 3_600_000;

let timer: ReturnType<typeof setInterval> | null = null;

/** Close tickets nobody has written in for the server's Auto-Close time. */
export async function closeInactiveTickets(client: Client, now: number = Date.now()): Promise<void> {
  const servers = await getPrisma().ticketGuildSettings.findMany({
    where: { autoCloseHours: { gt: 0 } },
    select: { guildId: true, autoCloseHours: true },
  });

  for (const { guildId, autoCloseHours } of servers) {
    const guild = client.guilds.cache.get(guildId);
    if (!guild) continue;
    const cutoff = now - autoCloseHours * HOUR_MS;

    for (const ticket of await getInactiveTickets(guildId, new Date(cutoff))) {
      try {
        const channel = guild.channels.cache.get(ticket.channelId);
        // A message's ID holds the time it was sent, even if it was deleted since.
        const lastMessageId = channel?.isTextBased() ? channel.lastMessageId : null;
        if (lastMessageId && SnowflakeUtil.timestampFrom(lastMessageId) > cutoff) continue;

        await closeTicketInDiscord(guild, ticket, {
          closedBy: "FluxCore",
          reason: `No messages for ${autoCloseHours} hour${autoCloseHours === 1 ? "" : "s"}`,
        });
      } catch (error) {
        logger.error(
          `Failed to auto-close ticket ${ticket.id}`,
          error instanceof Error ? error : new Error(String(error)),
        );
      }
    }
  }
}

export function startTicketAutoClose(client: Client): void {
  if (timer) return;
  const check = () =>
    closeInactiveTickets(client).catch((error: unknown) =>
      logger.error("Ticket auto-close check failed", error instanceof Error ? error : new Error(String(error))),
    );
  void check();
  timer = setInterval(() => void check(), CHECK_INTERVAL_MS);
  timer.unref();
}

export function stopTicketAutoClose(): void {
  if (timer) clearInterval(timer);
  timer = null;
}
