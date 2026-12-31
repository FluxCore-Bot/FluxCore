import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { describe, it, expect } from "vitest";

describe("toast styles", () => {
  it("ship in the stylesheet, since the production CSP blocks the ones Sonner injects", () => {
    const css = readFileSync(join(__dirname, "../../../../src/client/styles.css"), "utf8");
    expect(css).toContain('@import "sonner/dist/styles.css"');
    // The path has to keep existing, and to be what pins toasts to the window.
    const path = createRequire(import.meta.url).resolve("sonner/dist/styles.css");
    expect(readFileSync(path, "utf8")).toMatch(/\[data-sonner-toaster\][^}]*position:\s*fixed/);
  });
});
