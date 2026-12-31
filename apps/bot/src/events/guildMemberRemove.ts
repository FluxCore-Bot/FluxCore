import type { Event } from "@fluxcore/types";
import { AuditLogEvent, type Guild, type GuildMember, type PartialGuildMember } from "discord.js";
import { getLogConfig } from "@fluxcore/systems/logging/config";
import { createLogEntry } from "@fluxcore/systems/logging/persistence";
import { sendLogEmbed } from "@fluxcore/systems/logging/sender";
import { formatMemberLeave } from "@fluxcore/systems/logging/formatter";
import { getWelcomeConfig } from "@fluxcore/systems/welcome/config";
import { deliverWelcomeMessage } from "@fluxcore/systems/welcome/send";

/** How recent an audit log entry must be to explain a departure just now. */
const KICK_WINDOW_MS = 10_000;

/** Discord reports a kick as a member leaving; only the audit log tells them apart. */
async function findKick(
  guild: Guild,
  userId: string,
): Promise<{ executorId: string | null; reason: string | null } | null> {
  try {
    const logs = await guild.fetchAuditLogs({ type: AuditLogEvent.MemberKick, limit: 5 });
    const entry = logs.entries.find(
      (e) => e.targetId === userId && Date.now() - e.createdTimestamp < KICK_WINDOW_MS,
    );
    return entry ? { executorId: entry.executorId, reason: entry.reason } : null;
  } catch {
    // The bot may not be allowed to read the audit log.
    return null;
  }
}

const event: Event<"guildMemberRemove"> = {
  name: "guildMemberRemove",
  async execute(member: GuildMember | PartialGuildMember) {
    // === Logging ===
    if (!member.user.bot) {
      const config = await getLogConfig(member.guild.id, "member");
      if (config?.enabled) {
        const kick = await findKick(member.guild, member.id);
        const embed = formatMemberLeave(member as GuildMember);
        if (kick) {
          embed.setTitle("Member Kicked").addFields(
            { name: "Kicked by", value: kick.executorId ? `<@${kick.executorId}>` : "Unknown", inline: true },
            { name: "Reason", value: kick.reason?.slice(0, 1024) || "No reason provided" },
          );
        }
        await sendLogEmbed(member.guild, config.channelId, embed);

        const roles = member.roles.cache
          .filter((r) => r.id !== member.guild.id)
          .map((r) => r.id);

        await createLogEntry({
          guildId: member.guild.id,
          category: "member",
          eventType: kick ? "memberKick" : "memberLeave",
          targetId: member.id,
          executorId: kick?.executorId ?? undefined,
          content: {
            tag: member.user.tag,
            roles,
            memberCount: member.guild.memberCount,
            ...(kick?.reason && { reason: kick.reason }),
          },
        });
      }
    }

    // === Farewell ===
    const welcomeConfig = await getWelcomeConfig(member.guild.id);
    if (!welcomeConfig?.farewellEnabled || !welcomeConfig.farewellChannelId) return;
    // Runtime safety check, NOT a type-checker requirement — deliverWelcomeMessage's
    // `member` parameter is the narrow structural `WelcomeMember` interface, which
    // both GuildMember and PartialGuildMember already satisfy, so removing this
    // guard would not produce a compile error. `member` is partial only when the
    // client opts into GuildMember partials, which this bot does not (see
    // ExtendedClient.ts's intents), so this never fires in production today. Kept
    // so a farewell card is never rendered from a cache-incomplete member if that
    // ever changes — do not delete this as "dead code" just because tsc allows it.
    if (member.partial) return;

    const channel = member.guild.channels.cache.get(welcomeConfig.farewellChannelId);
    if (channel?.isTextBased() && channel.isSendable()) {
      await deliverWelcomeMessage({
        channel,
        member,
        style: welcomeConfig.farewellMessageStyle,
        content: welcomeConfig.farewellContent,
        embedConfig: welcomeConfig.farewellMessage,
        imageEnabled: welcomeConfig.farewellImageEnabled,
        imageSettings: welcomeConfig.farewellImageConfig,
        attachmentName: "farewell.png",
        label: "farewell",
      });
    }
  },
};

export default event;
