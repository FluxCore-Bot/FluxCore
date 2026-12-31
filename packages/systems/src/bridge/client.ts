import { config } from "@fluxcore/config";
import { logger } from "@fluxcore/utils";
import { BOT_TASK_FAILURES, type BotTask, type BotTaskResult } from "./types.js";

/** Longer than a transcript of a busy ticket takes, shorter than a proxy timeout. */
const TIMEOUT_MS = 20_000;

function parseResult(value: unknown): BotTaskResult | null {
  if (typeof value !== "object" || value === null || !("ok" in value)) return null;
  const known = (reason: unknown) => BOT_TASK_FAILURES.find((r) => r === reason);
  if (value.ok === true) {
    return {
      ok: true,
      ...("warning" in value && { warning: known(value.warning) }),
      ...("channelId" in value && typeof value.channelId === "string" && { channelId: value.channelId }),
    };
  }
  return { ok: false, reason: ("reason" in value && known(value.reason)) || "failed" };
}

/** Ask the bot to do something in Discord, and wait for what really happened. */
export async function askBot(task: BotTask): Promise<BotTaskResult> {
  if (!config.botSyncUrl) {
    logger.error(`Cannot run ${task.type}: BOT_SYNC_URL is not set, so the dashboard cannot reach the bot`);
    return { ok: false, reason: "unreachable" };
  }
  try {
    const res = await fetch(`${config.botSyncUrl}/tasks`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Sync-Secret": config.botSyncSecret },
      body: JSON.stringify(task),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const result = res.ok ? parseResult(await res.json()) : null;
    if (result) return result;
    logger.error(`Bot answered ${res.status} to ${task.type}`);
    return { ok: false, reason: "failed" };
  } catch (error) {
    logger.error(
      `Bot did not answer ${task.type}`,
      error instanceof Error ? error : new Error(String(error)),
    );
    return { ok: false, reason: "unreachable" };
  }
}
