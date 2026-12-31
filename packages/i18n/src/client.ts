import i18next from "i18next";
import { initReactI18next } from "react-i18next";
import HttpBackend from "i18next-http-backend";
import LanguageDetector from "i18next-browser-languagedetector";
import { supportedLanguageCodes, defaultLanguage } from "./languages.js";

/**
 * Initialize i18next for the React client.
 * Loads translations from the server via HTTP backend.
 *
 * `version` identifies this build's wording. It goes into every translation
 * URL, so browsers can keep the files for good and still fetch new ones as
 * soon as any text changes. Leave it out in development, where text changes
 * without a build.
 */
export async function initClientI18n(version?: string): Promise<typeof i18next> {
  await i18next
    .use(HttpBackend)
    .use(LanguageDetector)
    .use(initReactI18next)
    .init({
      supportedLngs: supportedLanguageCodes,
      fallbackLng: defaultLanguage,
      defaultNS: "common",
      ns: [
        "common", "errors", "landing",
        "overview", "rules", "tempvoice", "settings", "logs",
        "moderation", "warnings", "welcome", "roles", "leveling",
        "scheduled", "security", "tickets", "giveaways", "suggestions",
        "starboard", "commands", "permissions",
      ],

      detection: {
        order: ["localStorage", "navigator"],
        lookupLocalStorage: "fluxcore-language",
        caches: ["localStorage"],
      },

      backend: {
        loadPath: "/api/i18n/{{lng}}/{{ns}}",
        queryStringParams: version ? { v: version } : {},
      },

      interpolation: {
        escapeValue: false, // React already escapes
      },

      react: {
        useSuspense: true,
      },
    });

  return i18next;
}

export { i18next };
