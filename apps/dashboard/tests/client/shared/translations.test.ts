import { globSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  ACTION_TYPE_FIELDS,
  ACTION_TYPES,
  EVENT_TYPES,
  isSafeRuleName,
  TEMPLATE_VARIABLES,
} from "../../../../../packages/systems/src/actions/constants";
import { EVENT_TYPES_BY_CATEGORY } from "../../../../../packages/systems/src/logging/constants";
import { getAllTemplates } from "../../../../../packages/systems/src/welcome/image/templates/index";
import { makeAutomationLabels } from "../../../src/client/features/automation/lib/labels";

const LOCALES = join(__dirname, "../../../../../packages/i18n/src/locales");
const FILES = readdirSync(join(LOCALES, "en"));
const PLURAL = /_(zero|one|two|few|many|other)$/;

function flatten(node: unknown, path = ""): [string, string][] {
  if (typeof node === "string") return [[path, node]];
  if (typeof node !== "object" || node === null) return [];
  return Object.entries(node).flatMap(([key, value]) => flatten(value, path ? `${path}.${key}` : key));
}
/** Every text of a language, as "rules:filter.name". */
const load = (language: string) =>
  new Map(
    FILES.flatMap((file) =>
      flatten(JSON.parse(readFileSync(join(LOCALES, language, file), "utf8"))).map(
        ([key, text]): [string, string] => [`${file.replace(".json", "")}:${key}`, text],
      ),
    ),
  );
const variables = (text: string) => [...new Set(text.match(/\{\{?[\w.]+\}?\}|<\/?\d>/g))].sort();

const english = load("en");
const counted = [...english.keys()].filter((key) => key.endsWith("_other")).map((key) => key.replace(PLURAL, ""));

/** A missing text shows up in English, in the middle of someone's own language. */
describe.each(readdirSync(LOCALES).filter((language) => language !== "en"))("the dashboard in %s", (language) => {
  const texts = load(language);

  it("has every text", () => {
    const missing = [...english.keys()].filter((key) => !PLURAL.test(key) && !texts.has(key));
    expect(missing).toEqual([]);
  });

  it("has no sentence left in English", () => {
    // A few words can be the same in both languages, such as "Emoji".
    const words = (text: string) => text.replace(/\{[^}]*\}/g, "").match(/\S+/g)?.length ?? 0;
    const left = [...texts].filter(([key, text]) => text === english.get(key) && words(text) > 3);
    expect(left).toEqual([]);
  });

  it("has every plural form of the language", () => {
    const forms = new Intl.PluralRules(language).resolvedOptions().pluralCategories;
    const missing = counted.flatMap((key) => forms.map((form) => `${key}_${form}`)).filter((key) => !texts.has(key));
    expect(missing).toEqual([]);
  });

  it("suggests rule names the server accepts", () => {
    const refused = [...texts].filter(([key, name]) => /^rules:templates\.\w+Name$/.test(key) && !isSafeRuleName(name));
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
  const labels = makeAutomationLabels((key) => (english.has(`rules:${key}`) ? key : ""), undefined);
  const untranslated = [
    ...Object.keys(EVENT_TYPES).filter((type) => !labels.eventLabel(type).startsWith("eventTypes.")),
    ...Object.keys(ACTION_TYPES).filter((type) => !labels.actionLabel(type).startsWith("actionTypes.")),
    ...Object.keys(TEMPLATE_VARIABLES).filter(
      (token) => !labels.variableDescription(token).startsWith("templateVariables."),
    ),
    ...Object.entries(ACTION_TYPE_FIELDS).flatMap(([type, fields]) =>
      fields.filter((field) => !labels.fieldLabel(type, field.key, "").startsWith("actionFields.")).map((f) => f.key),
    ),
    ...Object.values(EVENT_TYPES_BY_CATEGORY)
      .flat()
      .filter((type) => !english.has(`logs:events.types.${type}`)),
    ...getAllTemplates()
      .map((template) => template.name)
      .filter((name) => !english.has(`welcome:imageEditor.templates.${name}`)),
  ];
  expect(untranslated).toEqual([]);
});

/** Without its text, the page shows the bare name, such as "welcome.title". */
it("has a text for every name the code asks for", () => {
  const client = join(__dirname, "../../../src/client");
  const code = globSync("**/*.{ts,tsx}", { cwd: client }).map((file) => readFileSync(join(client, file), "utf8")).join("\n");
  const names = new Set([...english.keys()].flatMap((key) => [key, key.replace(/^\w+:/, "")]));
  const known = (name: string) => names.has(name) || names.has(`${name}_other`);

  const asked = [...code.matchAll(/\bt\(\s*"([\w:.]+)"/g)].map(([, name]) => name);
  expect(asked.length).toBeGreaterThan(500);
  expect(asked.filter((name) => !known(name))).toEqual([]);

  // These are put together from a variable, so the check above cannot see them.
  const kinds = ["welcome", "farewell", "welcomeImage", "farewellImage"];
  const built = kinds.flatMap((kind) => [`welcome:${kind}.title`, `welcome:${kind}.description`]);
  expect(built.filter((name) => !known(name))).toEqual([]);
});

/** Serbian can be written both ways. One page in each is worse than either. */
it("writes Serbian in Cyrillic throughout", () => {
  // Names, codes and keys stay as they are everywhere.
  const names =
    /\b(FluxCore|Discord|TempVoice|starboard|Anti-Nuke|nuke|NSFW|XP|DM|ID|URL|HTTP|JSON|JPG|PNG|WebP|MB|Regex|Cron|Hex|Unicode|Enter|Escape|Delete|Del|MANAGE_GUILD|name#0001|User#0001|min)\b/gi;
  const latin = [...load("sr")].filter(
    ([key, text]) =>
      key !== "tempvoice:fields.templatePlaceholder" &&
      /[a-z]{2}/i.test(text.replace(/\{[^}]*\}|https?:\S*|@everyone|\/[a-z]+|#[0-9A-F]{6}/g, "").replace(names, "")),
  );
  expect(latin).toEqual([]);
});
