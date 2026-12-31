import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * A short id for the dashboard's wording: the same for the same translation
 * files, different as soon as any of them changes.
 */
export function localesVersion(dir: string): string {
  const hash = createHash("sha256");
  for (const file of readdirSync(dir, { recursive: true, encoding: "utf8" }).sort()) {
    if (!file.endsWith(".json")) continue;
    // Separators keep a renamed file from hashing like an edited one.
    hash.update(file.replaceAll("\\", "/")).update("\0");
    hash.update(readFileSync(join(dir, file))).update("\0");
  }
  return hash.digest("base64url").slice(0, 10);
}
