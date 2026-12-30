/// <reference types="vitest/config" />
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { thirdPartyLicenses } from "./tooling/third-party-licenses.ts";

const backend = process.env.CHESSLENS_BACKEND_URL ?? "http://127.0.0.1:8000";

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    thirdPartyLicenses({
      // Fonts are imported from CSS and bundler helpers are injected, so neither shows up as a module.
      include: [
        "@fontsource-variable/inter",
        "@fontsource-variable/fraunces",
        "@fontsource-variable/jetbrains-mono",
        "vite",
        "rolldown",
      ],
      extras: [
        {
          title: "Chess pieces in /pieces/cburnett/ (separate files, not bundled code)",
          file: "public/pieces/cburnett/LICENSE.md",
        },
      ],
    }),
  ],
  server: {
    host: "127.0.0.1",
    port: 5173,
    strictPort: true,
    proxy: {
      "/api": { target: backend, changeOrigin: false },
      "/django-admin": { target: backend, changeOrigin: false },
    },
  },
  preview: { host: "127.0.0.1", port: 4173 },
  build: {
    outDir: "dist",
    sourcemap: false,
    chunkSizeWarningLimit: 700,
  },
  test: {
    environment: "jsdom",
    globals: false,
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.test.{ts,tsx}", "tooling/**/*.test.ts"],
    css: false,
  },
});
