import { EmbedBuilder, type Client } from "discord.js";
import { getGuildSettingsOrDefault } from "@fluxcore/systems/actions/config";
import type { ActionRule } from "@fluxcore/systems/actions/types";
import { LOG_COLORS } from "@fluxcore/systems/logging/constants";
import { sendLogEmbed } from "@fluxcore/systems/logging/sender";

/** A rule on every message would otherwise fill the channel with one failure. */
const REPEAT_AFTER_MS = 10 * 60_000;
const lastReported = new Map<string, number>();

/** Tell staff that a rule is broken, in the Settings page's log channel. */
export async function reportRuleFailure(
  client: Client,
  rule: ActionRule,
  actionType: string,
  error: string,
  now: number = Date.now(),
): Promise<void> {
  const { logChannelId } = getGuildSettingsOrDefault(rule.guildId);
  const guild = client.guilds.cache.get(rule.guildId);
  if (!logChannelId || !guild) return;

  const key = `${rule.id}:${actionType}`;
  if (now - (lastReported.get(key) ?? -Infinity) < REPEAT_AFTER_MS) return;
  for (const [old, at] of lastReported) if (now - at >= REPEAT_AFTER_MS) lastReported.delete(old);
  lastReported.set(key, now);

  await sendLogEmbed(
    guild,
    logChannelId,
    new EmbedBuilder()
      .setColor(LOG_COLORS.moderation)
      .setTitle("Automation Rule Failed")
      .addFields(
        { name: "Rule", value: rule.name.slice(0, 1024), inline: true },
        { name: "Action", value: actionType, inline: true },
        { name: "Error", value: error.slice(0, 1024) || "Unknown error" },
      )
      .setTimestamp(),
  );
}
