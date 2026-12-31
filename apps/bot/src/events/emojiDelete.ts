import type { GuildEmoji } from "discord.js";
import type { Event } from "@fluxcore/types";
import { logEmojiChange } from "../shared/systems/emojiLog.js";

const event: Event<"emojiDelete"> = {
  name: "emojiDelete",
  async execute(emoji: GuildEmoji) {
    await logEmojiChange(emoji, "removed");
  },
};

export default event;
