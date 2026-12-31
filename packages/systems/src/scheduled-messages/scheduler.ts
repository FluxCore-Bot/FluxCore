import type { Client } from "discord.js";
import { logger } from "@fluxcore/utils";
import { JobQueue } from "../queue/JobQueue.js";
import { getDueMessages, markMessageExecuted } from "./persistence.js";
import { sendScheduledMessage } from "./send.js";
import { SCHEDULER_CHECK_INTERVAL_MS } from "./constants.js";
import type { ScheduledMessageRow } from "./types.js";

let producerTimer: ReturnType<typeof setInterval> | null = null;
let queue: JobQueue<ScheduledMessageRow> | null = null;

export async function startScheduledMessageScheduler(client: Client): Promise<void> {
  queue = new JobQueue<ScheduledMessageRow>(async (msg) => {
    try {
      const guild = await client.guilds.fetch(msg.guildId);
      await sendScheduledMessage(guild, msg);

      await markMessageExecuted(msg.id, msg.cronExpr, msg.timezone);
      logger.debug(`Scheduled message ${msg.id} sent to ${msg.channelId} in ${msg.guildId}`);
    } catch (error) {
      logger.error(
        `Scheduled message ${msg.id} failed`,
        error instanceof Error ? error : new Error(String(error)),
      );
      try {
        await markMessageExecuted(msg.id, msg.cronExpr, msg.timezone);
      } catch {
        // Ignore secondary failure
      }
    }
  });

  queue.start();

  // Run immediately on startup
  const due = await getDueMessages();
  queue.enqueue(due);

  producerTimer = setInterval(async () => {
    try {
      const due = await getDueMessages();
      queue!.enqueue(due);
    } catch (error) {
      logger.error(
        "Scheduled message check failed",
        error instanceof Error ? error : new Error(String(error)),
      );
    }
  }, SCHEDULER_CHECK_INTERVAL_MS);
  (producerTimer as unknown as { unref: () => void }).unref();

  logger.info("Scheduled messages scheduler started");
}

export function stopScheduledMessageScheduler(): void {
  if (producerTimer) {
    clearInterval(producerTimer);
    producerTimer = null;
  }
  if (queue) {
    queue.stop();
    queue = null;
  }
}
