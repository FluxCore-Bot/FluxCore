import { readdir } from "node:fs/promises";
import { join } from "node:path";

/**
 * A file that can be imported and run. Builds put `.d.ts` files next to the
 * `.js` ones; those only describe types and fail when imported.
 */
export function isModuleFile(name: string): boolean {
  return (name.endsWith(".ts") || name.endsWith(".js")) && !name.endsWith(".d.ts");
}

export async function getFiles(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const files: string[] = [];

  for (const entry of entries) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await getFiles(fullPath)));
    } else if (isModuleFile(entry.name)) {
      files.push(fullPath);
    }
  }

  return files;
}
