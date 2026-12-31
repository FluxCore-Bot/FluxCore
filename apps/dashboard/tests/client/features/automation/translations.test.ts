import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  ACTION_TYPE_FIELDS,
  ACTION_TYPES,
  EVENT_TYPES,
  isSafeRuleName,
  TEMPLATE_VARIABLES,
} from "../../../../../../packages/systems/src/actions/constants";
import { makeAutomationLabels } from "../../../../src/client/features/automation/lib/labels";

const LOCALES = join(__dirname, "../../../../../../packages/i18n/src/locales");
const PLURAL = /_(zero|one|two|few|many|other)$/;

function flatten(node: unknown, path = ""): [string, string][] {
  if (typeof node === "string") return [[path, node]];
  if (typeof node !== "object" || node === null) return [];
  return Object.entries(node).flatMap(([key, value]) => flatten(value, path ? `${path}.${key}` : key));
}
const load = (language: string) =>
  new Map(flatten(JSON.parse(readFileSync(join(LOCALES, language, "rules.json"), "utf8"))));
const variables = (text: string) => [...new Set(text.match(/\{\{?[\w.]+\}?\}/g))].sort();

const english = load("en");
const counted = [...english.keys()].filter((key) => key.endsWith("_other")).map((key) => key.replace(PLURAL, ""));

/** A missing text shows up in English, in the middle of someone's own language. */
describe.each(readdirSync(LOCALES).filter((language) => language !== "en"))("Automation in %s", (language) => {
  const texts = load(language);

  it("has every text", () => {
    const missing = [...english.keys()].filter((key) => !PLURAL.test(key) && !texts.has(key));
    expect(missing).toEqual([]);
  });

  it("has no sentence left in English", () => {
    // One or two words can be the same in both languages, such as "Emoji".
    const left = [...texts].filter(([key, text]) => text === english.get(key) && text.split(" ").length > 2);
    expect(left).toEqual([]);
  });

  it("has every plural form of the language", () => {
    const forms = new Intl.PluralRules(language).resolvedOptions().pluralCategories;
    const missing = counted.flatMap((key) => forms.map((form) => `${key}_${form}`)).filter((key) => !texts.has(key));
    expect(missing).toEqual([]);
  });

  it("suggests rule names the server accepts", () => {
    const refused = [...texts].filter(([key, name]) => /^templates\.\w+Name$/.test(key) && !isSafeRuleName(name));
    expect(refused).toEqual([]);
  });

  it("keeps the variables", () => {
    const changed = [...texts].filter(([key, text]) => {
      const original = english.get(key) ?? english.get(key.replace(PLURAL, "_other"));
      // A form for exactly one or two may write the number out.
      const written = /_(zero|one|two)$/.test(key) ? ["{{count}}"] : [];
      return (
        original !== undefined &&
        variables(original).filter((v) => !written.includes(v)).join() !==
          variables(text).filter((v) => !written.includes(v)).join()
      );
    });
    expect(changed).toEqual([]);
  });
});

it("can translate everything the server names", () => {
  // Answers with the key itself where there is a text, as i18next would not.
  const labels = makeAutomationLabels((key) => (english.has(key) ? key : ""), undefined);
  const untranslated = [
    ...Object.keys(EVENT_TYPES).filter((type) => !labels.eventLabel(type).startsWith("eventTypes.")),
    ...Object.keys(ACTION_TYPES).filter((type) => !labels.actionLabel(type).startsWith("actionTypes.")),
    ...Object.keys(TEMPLATE_VARIABLES).filter(
      (token) => !labels.variableDescription(token).startsWith("templateVariables."),
    ),
    ...Object.entries(ACTION_TYPE_FIELDS).flatMap(([type, fields]) =>
      fields.filter((field) => !labels.fieldLabel(type, field.key, "").startsWith("actionFields.")).map((f) => f.key),
    ),
  ];
  expect(untranslated).toEqual([]);
});
