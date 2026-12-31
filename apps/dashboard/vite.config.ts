import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { resolve } from "path";
import { vendorChunk } from "./vite.chunks";
import { localesVersion } from "./vite.locales";

export default defineConfig({
  root: resolve(__dirname, "src/client"),
  publicDir: resolve(__dirname, "public"),
  plugins: [react(), tailwindcss()],
  define: {
    __LOCALES_VERSION__: JSON.stringify(
      localesVersion(resolve(__dirname, "../../packages/i18n/src/locales")),
    ),
  },
  resolve: {
    alias: {
      "@": resolve(__dirname, "src/client"),
    },
  },
  build: {
    outDir: resolve(__dirname, "dist/client"),
    emptyOutDir: true,
    // Small files are put inside the CSS as data: addresses, which the
    // production security policy does not accept for fonts.
    assetsInlineLimit: (file) => (/\.woff2?$/.test(file) ? false : undefined),
    rollupOptions: {
      output: {
        // Split large third-party libraries into their own long-lived,
        // cacheable chunks so they aren't re-downloaded on app code changes.
        manualChunks: vendorChunk,
      },
    },
  },
  server: {
    port: 5173,
    host: process.env.VITE_HOST ?? "127.0.0.1",
    proxy: {
      "/auth": {
        target: "http://localhost:3000",
        changeOrigin: true,
      },
      "/api": {
        target: "http://localhost:3000",
        changeOrigin: true,
      },
      // Fastify serves the welcome-preview fonts and uploaded backgrounds;
      // without these the dev preview silently falls back to OS fonts and
      // blank backgrounds (loadFace/loadImage swallow the 404s).
      "/fonts": {
        target: "http://localhost:3000",
        changeOrigin: true,
      },
      "/uploads": {
        target: "http://localhost:3000",
        changeOrigin: true,
      },
    },
  },
});
