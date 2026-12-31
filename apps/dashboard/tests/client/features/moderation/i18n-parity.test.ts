import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";

const LOCALES_DIR = join(__dirname, "../../../../../../packages/i18n/src/locales");
const langs = readdirSync(LOCALES_DIR);

// Every string added for the page's failure, refusal, deletion and status states. The
// English fallback hides a missed locale at runtime, so check them here.
const text = z.string().trim().min(1);
const Strings = z.object({
  loadError: z.object({ title: text, desc: text, noAccess: text }),
  deleteDialog: z.object({
    title: text.includes("{{id}}"),
    irreversible: text,
    blockedTitle: text.includes("{{id}}"),
    blockedDesc: text,
    expires: text,
  }),
  settings: z.object({ loadFailed: text, noAccess: text, channelMissing: text, dmOnPunishmentDesc: text }),
  toast: z.object({
    settingFailed: text,
    caseDeleted: text,
    caseUpdated: text,
    deleteFailed: text,
    updateFailed: text,
  }),
  empty: z.object({ title: text, desc: text.includes("/tempban") }),
  problem: z.object({ gone: text, forbidden: text, retry: text }),
  editDialog: z.object({ required: text, tooLong: text.includes("{{max}}"), restored: text }),
  edited: text.includes("{{name}}"),
  previousReason: text,
  showCases: text.includes("{{name}}"),
  table: z.object({ noCasesDesc: text, controls: text }),
  filter: z.object({
    anyModerator: text,
    from: text,
    to: text,
    clear: text,
    anyMember: text,
    memberHint: text,
    searchFailed: text,
    useId: text.includes("{{id}}"),
  }),
  status: z.object({
    running: text.includes("{{when}}"),
    ended: text,
    overdue: text,
    unbanFailed: text,
  }),
  details: text.includes("{{id}}"),
  memberWarnings: text.includes("{{total}}"),
});

function strings(lang: string): string[] {
  const raw: unknown = JSON.parse(
    readFileSync(join(LOCALES_DIR, lang, "moderation.json"), "utf8"),
  );
  return Object.values(Strings.parse(raw)).flatMap((group) =>
    typeof group === "string" ? [group] : Object.values(group),
  );
}

describe("moderation i18n", () => {
  it("covers all 48 locales", () => {
    expect(langs).toHaveLength(48);
  });

  it.each(langs.filter((l) => l !== "en"))("%s translates every new string", (lang) => {
    const english = strings("en");
    expect(strings(lang).filter((value, i) => value === english[i])).toEqual([]);
  });
});
