import { describe, it, expect, vi } from "vitest";

vi.mock("@fluxcore/config", () => ({
  config: {
    token: "test-token",
    clientId: "test-client-id",
    logLevel: "info",
  },
}));

import { getFiles } from "@fluxcore/utils";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";

const dirname = fileURLToPath(new URL(".", import.meta.url));

describe("getFiles", () => {
  it("recursively finds .ts files in a directory", async () => {
    const srcDir = join(dirname, "..", "..", "src", "events");
    const files = await getFiles(srcDir);

    expect(files.length).toBeGreaterThan(0);
    expect(files.every((f) => f.endsWith(".ts") || f.endsWith(".js"))).toBe(
      true,
    );
  });

  it("finds files in subdirectories", async () => {
    const featuresDir = join(dirname, "..", "..", "src", "features");
    const files = await getFiles(featuresDir);

    // Should find files in general/, moderation/, utility/, tempvoice/, automation/
    expect(files.length).toBeGreaterThanOrEqual(10);
    expect(files.some((f) => f.includes("general"))).toBe(true);
    expect(files.some((f) => f.includes("moderation"))).toBe(true);
    expect(files.some((f) => f.includes("utility"))).toBe(true);
  });

  it("leaves out type declarations, which a build puts beside the code", async () => {
    const dir = mkdtempSync(join(tmpdir(), "fluxcore-files-"));
    for (const name of ["help.js", "help.d.ts", "help.js.map", "help.d.ts.map", "ping.ts"]) {
      writeFileSync(join(dir, name), "");
    }
    expect((await getFiles(dir)).map((file) => basename(file)).sort()).toEqual(["help.js", "ping.ts"]);
  });

  it("throws for non-existent directory", async () => {
    await expect(getFiles("/nonexistent/path")).rejects.toThrow();
  });
});
