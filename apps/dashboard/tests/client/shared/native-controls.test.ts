import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const CLIENT = join(__dirname, "../../../src/client");
const TAG = /<([A-Za-z][\w.]*)\b((?:[^>{]|\{(?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*\}|=>)*?)>/g;

/** Things each browser or operating system draws in its own way. */
export function nativeControls(source: string, file: string): string[] {
  const found: string[] = [];
  const add = (index: number, what: string) =>
    found.push(`${file}:${source.slice(0, index).split("\n").length} ${what}`);

  for (const { index, 1: tag, 2: props } of source.matchAll(TAG)) {
    if (/^(select|details|dialog|progress|meter|datalist)$/.test(tag)) add(index, `<${tag}>`);
    const type = /\stype="([\w-]+)"/.exec(props)?.[1] ?? "";
    // XAxis and friends also take a "type".
    if (/^(input|Input)$/.test(tag)) {
      if (/^(date|time|datetime-local|month|week|color|range|checkbox|radio)$/.test(type)) add(index, `type="${type}"`);
      if (tag === "input" && type === "number") add(index, 'type="number" outside Input');
    }
    if (/^[a-z]/.test(tag) && tag !== "iframe" && /\stitle=/.test(props)) add(index, `title on <${tag}>`);
  }
  for (const { index, 0: call } of source.matchAll(/\b(?:window\.)?(?:confirm|alert|prompt)\((?=["'`t])|\.toLocale\w*String\(/g)) {
    add(index, call);
  }
  return found;
}

describe("the dashboard looks the same in every browser", () => {
  it("spots what a browser would draw itself", () => {
    expect(
      nativeControls(
        '<select>\n<Input type="date" />\n<input type="number" />\n<span title={x}>\nconfirm("?")\nd.toLocaleString()',
        "x",
      ),
    ).toEqual([
      "x:1 <select>", 'x:2 type="date"', 'x:3 type="number" outside Input', "x:4 title on <span>",
      "x:5 confirm(", "x:6 .toLocaleString(",
    ]);
    expect(nativeControls('<Input type="number" />\n<PageHeader title={x} />\n<XAxis type="number" />', "x")).toEqual([]);
  });

  it("uses the shared components on every page", () => {
    const files = readdirSync(CLIENT, { recursive: true, encoding: "utf8" })
      .filter((file) => /\.tsx?$/.test(file))
      // The places that wrap a native control, and the one that formats.
      .filter((file) => !["shared/ui/input.tsx", "shared/lib/format.ts"].includes(file));
    expect(files.flatMap((file) => nativeControls(readFileSync(join(CLIENT, file), "utf8"), file))).toEqual([]);
  });

  it("loads nothing from Google Fonts", () => {
    expect(readFileSync(join(CLIENT, "index.html"), "utf8")).not.toMatch(/googleapis|gstatic/);
  });
});
