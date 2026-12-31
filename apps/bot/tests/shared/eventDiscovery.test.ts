import { EventEmitter } from "node:events";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect, vi } from "vitest";

vi.mock("@fluxcore/config", () => ({
  config: { token: "t", clientId: "c", guildId: undefined, logLevel: "error" },
}));

import { isModuleFile } from "@fluxcore/utils";
import { loadEvents } from "../../src/shared/handlers/eventHandler.js";
import customCommands from "../../src/events/customCommands.js";

const SRC = join(__dirname, "../../src");

describe("event loading", () => {
  it("attaches the custom command handler, so custom commands actually run", async () => {
    const client = new EventEmitter();
    const execute = vi.spyOn(customCommands, "execute").mockResolvedValue(undefined);
    await loadEvents(client as never);
    client.emit("messageCreate", { guild: null, author: { bot: true } });
    expect(execute).toHaveBeenCalledTimes(1);
  }, 20_000);

  it("tells code from the type declarations a build puts beside it", () => {
    expect(["ready.js", "ready.ts", "ready.d.ts", "ready.js.map"].filter(isModuleFile)).toEqual(["ready.js", "ready.ts"]);
  });

  it("finds every event handler in the folder the loader reads", () => {
    // Custom commands were dead for months: a refactor moved their handler out
    // of events/, and its own test kept passing because it imported the file.
    const strays = readdirSync(SRC, { recursive: true, encoding: "utf8" })
      .filter((file) => file.endsWith(".ts") && !/^events[\\/]/.test(file))
      .filter((file) => /^const \w+: Event<"/m.test(readFileSync(join(SRC, file), "utf8")));
    expect(strays).toEqual([]);
  });
});
