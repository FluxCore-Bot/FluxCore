import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { localesVersion } from "../vite.locales";

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "locales-"));
  for (const lang of ["en", "de"]) {
    mkdirSync(join(dir, lang));
    writeFileSync(join(dir, lang, "common.json"), `{"a":"${lang}"}`);
  }
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe("localesVersion", () => {
  it("stays the same while the wording does, so caches survive a rebuild", () => {
    const before = localesVersion(dir);
    writeFileSync(join(dir, "en", "notes.txt"), "not a translation");
    expect(localesVersion(dir)).toBe(before);
    expect(before).toMatch(/^[\w-]{10}$/);
  });

  it("changes when any language's text changes", () => {
    const before = localesVersion(dir);
    writeFileSync(join(dir, "de", "common.json"), `{"a":"neu"}`);
    expect(localesVersion(dir)).not.toBe(before);
  });

  it("changes when a file is renamed or added", () => {
    const before = localesVersion(dir);
    renameSync(join(dir, "de", "common.json"), join(dir, "de", "errors.json"));
    expect(localesVersion(dir)).not.toBe(before);
  });
});
