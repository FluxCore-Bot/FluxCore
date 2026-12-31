import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/** Path to locale files */
export const localesPath = join(dirname(fileURLToPath(import.meta.url)), "locales");
