import { supportedLanguageCodes } from "@fluxcore/i18n";
import { ACTION_TYPES, EVENT_TYPES } from "@fluxcore/systems/actions/constants";
import { navItems } from "../../shared/lib/navigation";

/** Overview and Settings are pages about the modules, not modules. */
const NOT_MODULES = new Set(["nav.overview", "nav.settings"]);

/**
 * The numbers on the landing page. Each is counted from the product itself, so
 * it cannot drift from what FluxCore does. Do not add figures that nothing
 * measures, such as servers, uptime or latency.
 */
export const facts = {
  modules: navItems.filter((item) => !NOT_MODULES.has(item.i18nKey)).length,
  languages: supportedLanguageCodes.length,
  triggers: Object.keys(EVENT_TYPES).length,
  actions: Object.keys(ACTION_TYPES).length,
};
