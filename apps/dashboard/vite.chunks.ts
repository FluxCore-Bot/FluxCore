const REACT_CORE = new Set(["react", "react-dom", "scheduler", "use-sync-external-store"]);

/**
 * Name of the npm package a module belongs to, e.g. `@tanstack/react-query`.
 *
 * Only the segment after the LAST `node_modules/` is the package. Matching on
 * the whole path is wrong under pnpm, whose store directories embed peer
 * dependencies (`.pnpm/@radix-ui+react-menu@2_react-dom@19/node_modules/...`),
 * so a plain `includes("react-dom")` also claims Radix, TanStack and Recharts.
 */
function packageName(id: string): string | undefined {
  const path = id.split("\\").join("/");
  const marker = "/node_modules/";
  const start = path.lastIndexOf(marker);
  if (start === -1) return undefined;
  const [first, second] = path.slice(start + marker.length).split("/");
  return first?.startsWith("@") ? `${first}/${second}` : first;
}

/**
 * Vendor chunk for a module, or undefined to let Rollup decide.
 *
 * React must have its own explicit chunk that imports no other vendor chunk.
 * Otherwise Rollup folds it into whichever chunk reaches it first, the chunks
 * import each other in a cycle, and the app dies on load with
 * "Cannot read properties of undefined (reading 'createContext')".
 */
export function vendorChunk(id: string): string | undefined {
  const name = packageName(id);
  if (!name) return undefined;
  if (REACT_CORE.has(name)) return "react-vendor";
  if (name === "recharts" || name.startsWith("d3-") || name.startsWith("victory-"))
    return "charts";
  if (name.startsWith("@tanstack/")) return "tanstack";
  if (name.startsWith("@radix-ui/")) return "radix";
  if (name === "react-i18next" || name.startsWith("i18next")) return "i18n";
  if (name === "lucide-react") return "icons";
  return undefined;
}
