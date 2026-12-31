import type { GuildEmoji } from "discord.js";
import type { Event } from "@fluxcore/types";
import { logEmojiChange } from "../shared/systems/emojiLog.js";

const event: Event<"emojiCreate"> = {
  name: "emojiCreate",
  async execute(emoji: GuildEmoji) {
    await logEmojiChange(emoji, "added");
  },
};

export default event;
