import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const CLIENT = join(__dirname, "../../../src/client");
const CONTROL =
  /<(Switch|SelectTrigger|Input|Textarea|DiscordSelect|DiscordMultiSelect|Checkbox)\b((?:[^>{]|\{(?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*\}|=>)*?)\/?>/g;

/** Controls a screen reader would announce with no name, as "file:line <Tag>". */
export function unnamedControls(source: string, file: string): string[] {
  const found: string[] = [];
  for (const match of source.matchAll(CONTROL)) {
    const [, tag, props] = match;
    const line = source.slice(0, match.index).split("\n").length;
    const where = `${file}:${line} <${tag}>`;
    if (/\saria-label(?:ledby)?=/.test(props)) continue;
    // Renders its own label.
    if (tag === "DiscordMultiSelect" && /\slabel=/.test(props)) continue;
    const id = /\sid="([^"]+)"/.exec(props)?.[1];
    // An id only helps when a label points at it.
    const labelled = source.includes(`htmlFor="${id}"`) || new RegExp(`<Field\\s+id="${id}"`).test(source);
    if (id ? !labelled : !/\sid=\{/.test(props)) found.push(where);
  }
  return found;
}

function files(dir: string): string[] {
  return readdirSync(join(CLIENT, dir), { recursive: true, encoding: "utf8" })
    .filter((name) => name.endsWith(".tsx"))
    .map((name) => `${dir}/${name}`);
}

describe("form controls", () => {
  it("spots a control without a name, and one whose label points elsewhere", () => {
    expect(unnamedControls("<Switch checked={a} onCheckedChange={(v) => set(v)} />", "x")).toEqual([
      "x:1 <Switch>",
    ]);
    expect(unnamedControls('<Label htmlFor="a" />\n<Input id="b" />', "x")).toEqual(["x:2 <Input>"]);
    expect(unnamedControls('<Label htmlFor="a" />\n<Input id="a" />', "x")).toEqual([]);
    expect(unnamedControls('<Field id="a" label={b}>\n<Input id="a" />', "x")).toEqual([]);
    expect(unnamedControls('<Field id="b" label={b}>\n<Input id="a" />', "x")).toEqual(["x:2 <Input>"]);
  });

  it("all have a name on every page", () => {
    const missing = [...files("routes"), ...files("features")].flatMap((file) =>
      unnamedControls(readFileSync(join(CLIENT, file), "utf8"), file),
    );
    expect(missing).toEqual([]);
  });
});
