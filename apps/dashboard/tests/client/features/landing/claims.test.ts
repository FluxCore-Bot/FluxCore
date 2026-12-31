import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ACTION_TYPES, EVENT_TYPES } from "@fluxcore/systems/actions/constants";
import { facts } from "../../../../src/client/features/landing/facts";

const LOCALES = join(__dirname, "../../../../../../packages/i18n/src/locales");
const languages = readdirSync(LOCALES);
/** Every piece of text, without its key: "titleLine1" is not a claim. */
function landing(language: string): string {
  const texts: string[] = [];
  JSON.parse(readFileSync(join(LOCALES, language, "landing.json"), "utf8"), (_key, value: unknown) => {
    if (typeof value === "string") texts.push(value);
    return value;
  });
  return texts.join("\n");
}

describe("landing page claims", () => {
  it("counts what the product really has", () => {
    expect(facts).toEqual({
      modules: expect.any(Number),
      languages: languages.length,
      triggers: Object.keys(EVENT_TYPES).length,
      actions: Object.keys(ACTION_TYPES).length,
    });
    expect(facts.modules).toBeGreaterThan(10);
  });

  // The numbers come from `facts`. One typed into a translation would drift, as
  // "23 event types" did, or was never measured, as "99.9% uptime" was not.
  it.each(languages)("%s types no figures of its own", (language) => {
    const text = landing(language).replace(/\{\{\w+\}\}/g, "");
    expect(text).not.toMatch(/[0-9\u0660-\u0669\u06F0-\u06F9]/);
  });
});
