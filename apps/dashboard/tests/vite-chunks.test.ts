import { describe, it, expect } from "vitest";
import { vendorChunk } from "../vite.chunks";

// Paths as pnpm lays them out: the store directory embeds peer dependencies,
// so "react-dom" appears in the path of packages that are not react-dom.
// Matching on the whole path once split libraries across circular chunks and
// shipped a production bundle that crashed to a blank page on load.
const STORE = "/app/node_modules/.pnpm";

describe("vendorChunk", () => {
  it.each([
    ["react", `${STORE}/react@19.2.4/node_modules/react/index.js`],
    ["react/jsx-runtime", `${STORE}/react@19.2.4/node_modules/react/jsx-runtime.js`],
    ["react-dom", `${STORE}/react-dom@19.2.4_react@19.2.4/node_modules/react-dom/client.js`],
    ["scheduler", `${STORE}/scheduler@0.27.0/node_modules/scheduler/index.js`],
    [
      "use-sync-external-store",
      `${STORE}/use-sync-external-store@1.6.0_react@19.2.4/node_modules/use-sync-external-store/shim/index.js`,
    ],
  ])("keeps %s in the React chunk", (_name, id) => {
    expect(vendorChunk(id)).toBe("react-vendor");
  });

  it.each([
    ["radix", `${STORE}/@radix-ui+react-menu@2.1.16_@types+react-dom@19.2.3/node_modules/@radix-ui/react-menu/dist/index.mjs`],
    ["tanstack", `${STORE}/@tanstack+react-router@1.1.0_react-dom@19.2.4_react@19.2.4/node_modules/@tanstack/react-router/dist/index.js`],
    ["charts", `${STORE}/recharts@3.8.0_react-dom@19.2.4_react@19.2.4/node_modules/recharts/es6/index.js`],
    ["charts", `${STORE}/d3-shape@3.2.0/node_modules/d3-shape/src/index.js`],
    ["i18n", `${STORE}/react-i18next@15.7.4_i18next@25.0.0_react-dom@19.2.4/node_modules/react-i18next/dist/es/index.js`],
    ["i18n", `${STORE}/i18next-http-backend@3.0.0/node_modules/i18next-http-backend/esm/index.js`],
    ["icons", `${STORE}/lucide-react@0.577.0_react@19.2.4/node_modules/lucide-react/dist/esm/icons/shield.js`],
  ])("ignores peer names in the store path (%s)", (chunk, id) => {
    expect(vendorChunk(id)).toBe(chunk);
  });

  it("handles Windows separators", () => {
    expect(vendorChunk("C:\\app\\node_modules\\@radix-ui\\react-menu\\index.js")).toBe("radix");
  });

  it("leaves app code and other packages to Rollup", () => {
    expect(vendorChunk("/app/apps/dashboard/src/client/main.tsx")).toBeUndefined();
    expect(vendorChunk(`${STORE}/sonner@2.0.7_react-dom@19.2.4/node_modules/sonner/dist/index.mjs`)).toBeUndefined();
  });
});
