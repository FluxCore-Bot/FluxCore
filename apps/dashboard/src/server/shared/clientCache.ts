import { sep } from "node:path";

/** The part of the reply @fastify/static hands to `setHeaders`. */
interface HeaderTarget {
  header(name: string, value: string): unknown;
}

/**
 * Let browsers keep the built scripts and styles for good.
 *
 * Vite puts a content hash in every file name under `assets/`, so a new build
 * is a new URL and a cached copy can never be stale. Without this, browsers
 * asked again about all of them on every page load. `index.html` keeps the
 * default, because it is what points at the current files.
 */
export function setClientCacheHeaders(reply: HeaderTarget, filePath: string): void {
  if (filePath.split(sep).includes("assets")) {
    reply.header("Cache-Control", "public, max-age=31536000, immutable");
  }
}
