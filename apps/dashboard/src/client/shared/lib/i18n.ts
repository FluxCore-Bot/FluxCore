// vite-env.d.ts is gitignored, so ask for these types here.
/// <reference types="vite/client" />
import { initClientI18n } from "@fluxcore/i18n/client";

/** Set by vite.config.ts; changes whenever any translation does. */
declare const __LOCALES_VERSION__: string;

/** Initialize i18n — called once before React renders */
export const i18nReady = initClientI18n(
  import.meta.env.PROD ? __LOCALES_VERSION__ : undefined,
);
