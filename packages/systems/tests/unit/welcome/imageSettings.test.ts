import { describe, it, expect, vi } from "vitest";

vi.mock("@fluxcore/database", () => ({ getPrisma: vi.fn() }));

import { parseImageSettings } from "../../../src/welcome/config.js";
import { DEFAULT_WELCOME_IMAGE_SETTINGS as DEFAULTS } from "../../../src/welcome/image/constants.js";

describe("parseImageSettings", () => {
  it.each([["the column default", "{}"], ["null", null], ["JSON null", "null"], ["broken JSON", "{oops"]])(
    "gives a complete config for %s",
    (_name, value) => {
      expect(parseImageSettings(value, DEFAULTS)).toEqual(DEFAULTS);
    },
  );

  it("keeps what was saved and fills in only what is missing", () => {
    const parsed = parseImageSettings(
      JSON.stringify({ template: "neon", background: { type: "color", color: "#123456" }, title: { size: 50 } }),
      DEFAULTS,
    );
    expect(parsed.template).toBe("neon");
    expect(parsed.background).toMatchObject({ type: "color", color: "#123456" });
    expect(parsed.title).toEqual({ ...DEFAULTS.title, size: 50 });
    expect(parsed.avatar).toEqual(DEFAULTS.avatar);
  });
});
