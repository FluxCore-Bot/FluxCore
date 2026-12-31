import type { GuildEmoji } from "discord.js";
import type { Event } from "@fluxcore/types";
import { logEmojiChange } from "../shared/systems/emojiLog.js";

const event: Event<"emojiUpdate"> = {
  name: "emojiUpdate",
  async execute(before: GuildEmoji, after: GuildEmoji) {
    if (before.name !== after.name) await logEmojiChange(after, "renamed", before.name);
  },
};

export default event;
